#!/usr/bin/env python3
"""Exercise the actual standalone recording scripts without touching a user's screen."""

import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest


SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"


@unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"), "FFmpeg tools required")
class RecordingFinalization(unittest.TestCase):
    def test_failure_keeps_source_and_success_yields_decodable_video(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            seed = root / "fixture.mp4"
            ffmpeg = shutil.which("ffmpeg")
            subprocess.run([ffmpeg, "-v", "error", "-f", "lavfi", "-i", "color=s=16x16:r=2:d=1",
                            "-pix_fmt", "yuv420p", str(seed)], check=True)
            bin_dir = root / "bin"
            bin_dir.mkdir()
            stubs = {
                "sleep": "#!/bin/sh\n/bin/sleep 0.02\n",
                "tmux": "#!/bin/sh\nexit 0\n",
                "ffmpeg": """#!/bin/bash
if [[ " $* " == *" -f avfoundation "* ]]; then
  trap 'exit 0' TERM
  cp "$FIXTURE" "${!#}"
  while :; do /bin/sleep 0.02; done
fi
if [[ " $* " != *" -f null "* ]]; then
  case "$SIMULATE" in
    encode-fail) echo partial > "${!#}"; exit 1 ;;
    corrupt) echo corrupt > "${!#}"; exit 0 ;;
  esac
fi
exec "$REAL_FFMPEG" "$@"
""",
            }
            for name, body in stubs.items():
                cmd = bin_dir / name
                cmd.write_text(body)
                cmd.chmod(0o700)
            for name in ["record_template.sh", "record_segment.sh", "record_tutorial.sh"]:
                for mode in ["encode-fail", "corrupt", "ok"]:
                    with self.subTest(name=name, mode=mode):
                        case = root / (name + "-" + mode)
                        case.mkdir()
                        script = case / name
                        shutil.copyfile(SCRIPTS / name, script)
                        env = dict(os.environ, PATH=f"{bin_dir}:{os.environ['PATH']}", FIXTURE=str(seed),
                                   REAL_FFMPEG=ffmpeg, SIMULATE=mode, START_CLI="0")
                        proc = subprocess.run(["bash", str(script)], input="\n", capture_output=True,
                                              text=True, errors="replace", env=env, timeout=30)
                        out = case / "output"
                        if mode == "ok":
                            self.assertEqual(proc.returncode, 0, proc.stderr)
                            self.assertEqual(len(list(out.glob("*.mp4"))), 1)
                            self.assertFalse(list(out.glob(".recording.*")))
                            self.assertIn("最终文件:", proc.stdout)
                        else:
                            self.assertNotEqual(proc.returncode, 0, proc.stdout)
                            raw, = out.glob(".recording.*/source.mp4")
                            self.assertEqual(raw.read_bytes(), seed.read_bytes())
                            self.assertFalse(list(out.glob("*.mp4")))
                            self.assertIn(str(raw), proc.stderr)
                            self.assertNotIn("最终文件:", proc.stdout)


if __name__ == "__main__":
    unittest.main()
