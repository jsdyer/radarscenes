"""Exercise the exact isolated workflow script using synthetic credentials only."""
import base64
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import textwrap
import unittest


WORKFLOW = Path(__file__).resolve().parents[1] / '.github/workflows/earthdata-expiry.yml'
SOURCE = WORKFLOW.read_text(encoding='utf-8')
SCRIPT = textwrap.dedent(SOURCE.split('        run: |\n', 1)[1].split('\n      - name:', 1)[0])
NOW = 1800000000


def fixture(data):
    encoded = base64.urlsafe_b64encode(data).decode().rstrip('=')
    return 'synthetic.' + encoded + '.private'


class EarthdataExpiryTests(unittest.TestCase):
    def check_window(self, token, category, *, failure=False, warning=False, note=''):
        with tempfile.TemporaryDirectory() as tmp:
            summary = Path(tmp) / 'summary'
            output = Path(tmp) / 'output'
            # No inherited environment. Freeze only the synthetic test clock.
            code = f'import time\ntime.time = lambda: {NOW}\n' + SCRIPT
            run = subprocess.run([sys.executable, '-I', '-S', '-c', code], text=True,
                                 env={'EARTHDATA_TOKEN': token, 'GITHUB_OUTPUT': str(output),
                                      'GITHUB_STEP_SUMMARY': str(summary)}, capture_output=True)
            self.assertEqual(run.stderr, '')
            self.assertEqual(run.returncode, int(failure))
            self.assertEqual('::warning::' in run.stdout, warning)
            self.assertEqual('::error::' in run.stdout, failure)
            self.assertEqual(output.read_text(), 'window=' + category + '\n')
            report = summary.read_text()
            self.assertIn(category, report)
            self.assertIn(note, report)
            self.assertIn('Authentication was not tested', report)
            emitted = report + run.stdout
            self.assertNotRegex(emitted, r'private|synthetic|sensitive|\d{4}')
            if token.strip():
                self.assertNotIn(token, emitted)

    def test_inclusive_boundaries(self):
        for seconds, category in [(0, 'expired'), (1, 'within7'), (7*86400, 'within7'),
                                  (7*86400+0.1, 'within14'), (14*86400, 'within14'),
                                  (14*86400+1, 'within30'), (30*86400, 'within30'),
                                  (30*86400+1, 'within60'), (60*86400, 'within60'),
                                  (60*86400+1, 'over60')]:
            with self.subTest(seconds=seconds):
                token = fixture(json.dumps({'exp': NOW+seconds, 'note': 'sensitive'}).encode())
                self.check_window(token, category, failure=seconds <= 7*86400,
                                  warning=7*86400 < seconds <= 30*86400)

    def test_missing_opaque_or_malformed(self):
        self.check_window(' ', 'unknown', failure=True, note='missing')
        for token in ['synthetic-opaque', 'synthetic.a.private', fixture(b'bad'),
                      fixture(b'[]'), fixture(b'{}'), fixture(b'{"exp":true}'),
                      fixture(b'{"exp":NaN}'), fixture(b'{"exp":"1800001234"}'),
                      fixture(b'{"exp":1800001234000}'), fixture(b'\xff')]:
            self.check_window(token, 'unknown', warning=True, note='Confirm manually')

    def test_secret_scope(self):
        self.assertIn('permissions: {}', SOURCE)
        self.assertIn("github.ref == 'refs/heads/main'", SOURCE)
        self.assertIn('shell: python3 -I -S {0}', SOURCE)
        self.assertNotIn('uses:', SOURCE)
        self.assertEqual(SOURCE.count('${{ secrets.'), 1)
        self.assertNotIn('${{', SCRIPT)
