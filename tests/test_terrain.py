"""The offline suite uses neither service credentials nor network requests."""
from pathlib import Path
import json
import unittest
from urllib.error import HTTPError
from unittest.mock import MagicMock, patch

from scripts import terrain


class TerrainTests(unittest.TestCase):
    def test_dimensions_and_request_limits(self):
        studies = json.loads(Path('scripts/terrain.json').read_text())
        for example in studies:
            d = terrain.descriptor(example)
            self.assertLessEqual(max(d['width'],d['height']),560)
        self.assertEqual(terrain.descriptor(dict(example,id='new'))['id'],'new')
        for change in [dict(id='../outside'),dict(bounds=[-140,20,-110,50]),dict(dates=[])]:
            with self.assertRaises(ValueError):
                terrain.descriptor(dict(example,**change))

    def test_private_headers_do_not_follow_the_signed_redirect(self):
        signed = 'https://bucket.s3.us-west-2.amazonaws.com/data'
        with patch.object(terrain,'build_opener') as build:
            redirect = HTTPError('https://'+terrain.LP+'/item',302,'See other',{'Location':signed},None)
            ok = MagicMock()
            ok.__enter__.return_value.read.return_value = b'test'
            op = build.return_value.open
            op.side_effect = [redirect,ok]
            terrain.request('https://'+terrain.LP+'/item',earth='fixture')
            self.assertIn('Authorization',op.call_args_list[0].args[0].headers)
            self.assertNotIn('Authorization',op.call_args_list[1].args[0].headers)
        with self.assertRaises(terrain.Unavailable):
            terrain.request('https://outside.example.com',earth='fixture')
