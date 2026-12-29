import re
import unittest

from .test_orders import client


class Assets(unittest.TestCase):
    def test_pages_and_assets(self):
        for path in ("/", "/admin"):
            page = client.get(path)
            self.assertEqual(page.status_code, 200)
            assets = re.findall(r'(?:href|src)="(/frontend/[^"]+)"', page.text)
            self.assertIn("/frontend/app.js", assets)
            self.assertIn("/frontend/style.css", assets)
            for asset in assets:
                self.assertEqual(client.get(asset).status_code, 200, asset)
        self.assertEqual(client.get("/static/1.webp").status_code, 200)

    def test_private_paths_are_not_served(self):
        for path in ("/.env", "/backend/server.py", "/orders.db"):
            self.assertEqual(client.get(path).status_code, 404)
