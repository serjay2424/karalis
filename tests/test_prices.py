"""Compare actual browser prices to the server's checkout calculation."""

import json
import shutil
import subprocess
import unittest
from itertools import product
from pathlib import Path

from backend import pricing


@unittest.skipUnless(shutil.which("node"), "Node.js required for storefront comparison")
class PriceParity(unittest.TestCase):
    def test_menu_and_custom_pizzas(self):
        menu = json.loads(Path("business.json").read_text(encoding="utf8"))
        items = [i for i in menu["items"] if not i.get("hidden")]
        pizzas = [i["id"] for i in items if i["category"] == "Пицца"]
        codes = [str(i["id"]) for i in items]
        for first in pizzas:
            codes.append(f"{first}+")
            pizza = next(i for i in items if i["id"] == first)
            for size in (25, 30, 35):
                for mask in range(1, 1 << len(pizza["description"].split(","))):
                    codes.append(f"{first}:{size}:0:0:{mask}")
                    codes.append(f"{first}:{size}:1:5:{mask}:1:0")
            for size, thin, extras, crust in product((25, 30, 35), (0, 1), range(16), (0, 1)):
                codes.append(f"{first}:{size}:{thin}:{extras}:0:{crust}:0")
            for second in pizzas:
                if first != second:
                    codes.append(f"{first}:30:0:0:0:1:{second}")

        result = subprocess.run(
            ["node", "tests/storefront_prices.js"],
            input=json.dumps(codes), text=True, capture_output=True, check=True,
        )
        prices = json.loads(result.stdout)
        self.assertEqual(len(prices), len(codes))
        for code, price in zip(codes, prices):
            self.assertEqual(price, pricing.product(menu, code)[1], code)
