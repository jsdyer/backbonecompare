import json
from pathlib import Path
import shutil
import sys
import tempfile
import unittest
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from build import ROOT, build, metadata


class BuildTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        shutil.copytree(ROOT / "web", self.root / "web")
        shutil.copyfile(ROOT / "tool.json", self.root / "tool.json")
        shutil.copyfile(ROOT / "README.md", self.root / "README.md")

    def edit(self, **changes):
        tool = json.loads((self.root / "tool.json").read_text())
        tool.update(changes)
        (self.root / "tool.json").write_text(json.dumps(tool))

    def test_build_is_scoped_to_web_and_escapes_metadata(self):
        (self.root / "private.txt").write_text("must not publish")
        self.edit(title='<img src=x onerror="bad()">')
        build(self.root)
        page = (self.root / "dist/index.html").read_text()
        self.assertIn('&lt;img', page)
        self.assertNotIn('<img', page)
        self.assertNotIn('{{', page)
        self.assertRegex(page, r'href="\./style\.css\?v=[a-f0-9]{16}"')
        self.assertFalse((self.root / "dist/private.txt").exists())
        self.assertTrue((self.root / "dist/.nojekyll").exists())


    def test_asset_graph_version_tracks_provider_code_and_capture_changes(self):
        import re
        snapshot = (self.root / "web/data/networks.json").read_bytes()
        status = (self.root / "web/data/status.json").read_bytes()
        build(self.root)
        page = (self.root / "dist/index.html").read_text()
        version = re.search(r'app\.mjs\?v=([a-f0-9]{16})', page).group(1)
        app = (self.root / "dist/app.mjs").read_text()
        self.assertIn(f"'./model.mjs?v={version}'", app)
        self.assertIn(f"'./data/networks.json?v={version}'", app)
        self.assertIn(f'./style.css?v={version}', page)
        self.assertEqual((self.root / "dist/data/networks.json").read_bytes(), snapshot)
        self.assertEqual((self.root / "dist/data/status.json").read_bytes(), status)
        build(self.root)
        self.assertEqual((self.root / "dist/index.html").read_text(), page)
        model = self.root / "web/model.mjs"
        model.write_text(model.read_text() + "\n// Provider module changed\n")
        build(self.root)
        changed = (self.root / "dist/index.html").read_text()
        changed_version = re.search(r'app\.mjs\?v=([a-f0-9]{16})', changed).group(1)
        self.assertNotEqual(version, changed_version)
        data = self.root / "web/data/networks.json"
        data.write_bytes(snapshot + b"\n")
        build(self.root)
        self.assertNotIn(f"app.mjs?v={changed_version}", (self.root / "dist/index.html").read_text())

    def test_reporting_is_scoped_to_initialized_coolcode_tools(self):
        for owner, slug, enabled in [
            ("jsdyer", "coolcode-tool-template", False),
            ("another-owner", "my-tool", False),
            ("jsdyer", "my-tool", True),
        ]:
            with self.subTest(owner=owner, slug=slug):
                self.edit(id=slug, url=f"/{slug}/", source=f"https://github.com/{owner}/{slug}")
                build(self.root)
                page = (self.root / "dist/index.html").read_text()
                self.assertEqual('/assets/tool-metrics.js' in page, enabled)
                self.assertEqual(f'https://coolcode.ca/report/?tool={slug}' in page, enabled)
                self.assertNotIn("{{", page)

    def test_regional_comparison_contains_family_evidence_and_reopens_same_pair(self):
        build(self.root)
        for slug, a, b in [('videotron-vs-cogeco', 5769, 7992), ('northwestel-networks', 6058, 22573), ('northwestel-vs-telus', 22573, 852),
                           ('sasktel-vs-shaw', 803, 6327)]:
            relative = f'records/{slug}/'
            page = (self.root / 'dist' / relative / 'index.html').read_text()
            self.assertIn('Shared IPv4 and IPv6 evidence', page)
            self.assertIn(f'?a={a}&amp;b={b}', page)
            self.assertIn(f'<loc>https://coolcode.ca/backbonecompare/{relative}</loc>',
                          (self.root / 'dist/sitemap.xml').read_text())
        north = (self.root / 'dist/records/northwestel-networks/index.html').read_text()
        capture = json.loads((self.root / 'web/data/networks.json').read_text())
        if not capture['networks']['6058']['peering']['data']:
            self.assertIn('PeeringDB returned no network listing for AS6058', north)

    def test_url_matches_tool_id(self):
        self.edit(url="/different/")
        with self.assertRaises(ValueError): metadata(self.root)

    def test_requires_a_source_sentence_and_a_guide_note(self):
        (self.root / "README.md").write_text("# A tool")
        with self.assertRaisesRegex(ValueError, "README note"):
            metadata(self.root)
        self.edit(data_info={"mode": "local", "detail": ""})
        with self.assertRaisesRegex(ValueError, "homepage card"):
            metadata(self.root)

    def test_browser_access_is_explicit(self):
        self.edit(access="install")
        with self.assertRaisesRegex(ValueError, "immediately usable"):
            metadata(self.root)

    def test_failed_build_keeps_existing_output(self):
        build(self.root)
        existing = (self.root / "dist/index.html").read_bytes()
        self.edit(source="javascript:bad()")
        with self.assertRaises(ValueError): build(self.root)
        self.assertEqual((self.root / "dist/index.html").read_bytes(), existing)


if __name__ == "__main__": unittest.main()
