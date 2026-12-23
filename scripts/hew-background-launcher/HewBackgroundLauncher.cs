using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

namespace HewBackgroundLauncher
{
    // Starts the vendored Hew desktop app and hides its main window, so DSH's
    // Hew MCP connector can use --launch without showing the UI. The real
    // executable is read from HEW_BACKGROUND_TARGET or the sibling
    // hew-background.target file written by install.ps1.
    internal static class Program
    {
        private const int SW_HIDE = 0;

        private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern bool EnumWindows(EnumWindowsProc callback, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int GetClassName(IntPtr hWnd, StringBuilder className, int maxCount);

        [DllImport("user32.dll")]
        private static extern bool IsWindowVisible(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

        private static string ResolveTarget()
        {
            string target = Environment.GetEnvironmentVariable("HEW_BACKGROUND_TARGET");
            if (!string.IsNullOrWhiteSpace(target)) return target.Trim().Trim('"');

            string ownDir = Path.GetDirectoryName(System.Reflection.Assembly.GetExecutingAssembly().Location) ?? ".";
            string config = Path.Combine(ownDir, "hew-background.target");
            if (File.Exists(config))
            {
                target = File.ReadAllText(config).Trim().Trim('"');
                if (!string.IsNullOrWhiteSpace(target)) return target;
            }
            return null;
        }

        [STAThread]
        private static int Main()
        {
            string target = ResolveTarget();
            if (string.IsNullOrWhiteSpace(target) || !File.Exists(target)) return 2;

            try
            {
                var start = new ProcessStartInfo
                {
                    FileName = target,
                    WorkingDirectory = Path.GetDirectoryName(target),
                    UseShellExecute = false,
                    WindowStyle = ProcessWindowStyle.Hidden
                };
                var child = Process.Start(start);
                if (child == null) return 3;

                // Tauri's real window has class "Tauri Window". Process.MainWindowHandle
                // can point at an internal event-target window instead, so enumerate
                // top-level windows owned by the Hew process and hide every visible
                // Tauri window. Keep watching briefly for a late first show.
                uint targetPid = (uint)child.Id;
                bool sawWindow = false;
                int quietMs = 0;
                var clock = Stopwatch.StartNew();
                while (clock.ElapsedMilliseconds < 45000)
                {
                    if (child.HasExited) return 0;
                    int hiddenNow = 0;
                    EnumWindows(delegate(IntPtr hWnd, IntPtr lParam)
                    {
                        uint pid;
                        GetWindowThreadProcessId(hWnd, out pid);
                        if (pid != targetPid || !IsWindowVisible(hWnd)) return true;
                        var cls = new StringBuilder(128);
                        GetClassName(hWnd, cls, cls.Capacity);
                        if (cls.ToString() != "Tauri Window") return true;
                        ShowWindow(hWnd, SW_HIDE);
                        hiddenNow++;
                        return true;
                    }, IntPtr.Zero);

                    if (hiddenNow > 0)
                    {
                        sawWindow = true;
                        quietMs = 0;
                    }
                    else if (sawWindow)
                    {
                        quietMs += 25;
                        if (quietMs >= 3000) return 0;
                    }
                    Thread.Sleep(25);
                }
                return 0;
            }
            catch (Exception ex)
            {
                try
                {
                    string log = Path.Combine(Path.GetDirectoryName(System.Reflection.Assembly.GetExecutingAssembly().Location) ?? ".", "launcher-error.log");
                    File.AppendAllText(log, DateTime.UtcNow.ToString("o") + " " + ex + Environment.NewLine);
                }
                catch { }
                return 1;
            }
        }
    }
}
