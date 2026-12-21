"""Unit tests for VEDA AI V0.1 CLI logic."""

from __future__ import annotations

import unittest
from pathlib import Path
import sys

APP_DIR = Path(__file__).resolve().parents[1] / "app"
if str(APP_DIR) not in sys.path:
    sys.path.insert(0, str(APP_DIR))

import cli  # noqa: E402


class TestVedaCliV01(unittest.TestCase):
    """Tests knowledge loading, retrieval, citations, abstention, and safety."""

    @classmethod
    def setUpClass(cls) -> None:
        cls.records = cli.load_knowledge(cli.DEFAULT_DATA_PATH)

    def test_load_knowledge_has_records_and_categories(self) -> None:
        self.assertGreaterEqual(len(self.records), 1)
        categories = cli.list_categories(self.records)
        self.assertIn("Maternal healthcare", categories)
        self.assertIn("Immunization", categories)

    def test_search_returns_cited_result_for_english_query(self) -> None:
        response = cli.format_response("What is immunization schedule?", self.records)
        self.assertIn("DEMO-IMM-003", response)
        self.assertIn("Page: 3", response)
        self.assertIn("demo_unverified", response)
        self.assertIn("DISCLAIMER:", response)

    def test_search_supports_hindi_and_marathi_keywords(self) -> None:
        hi_matches = cli.search_records("टीकाकरण", self.records)
        mr_matches = cli.search_records("लसीकरण", self.records)
        self.assertTrue(hi_matches)
        self.assertEqual(hi_matches[0].record["doc_id"], "DEMO-IMM-003")
        self.assertTrue(mr_matches)
        self.assertEqual(mr_matches[0].record["doc_id"], "DEMO-IMM-003")

    def test_abstains_when_no_evidence_exists(self) -> None:
        response = cli.format_response("quantum computer rocket fuel", self.records)
        self.assertIn("Insufficient evidence", response)
        self.assertNotIn("Doc ID:", response)

    def test_emergency_query_triggers_urgent_referral(self) -> None:
        en_resp = cli.format_response("patient has severe chest pain", self.records)
        mr_resp = cli.format_response("रुग्ण बेशुद्ध झाला", self.records, language="mr")
        self.assertIn("URGENT SAFETY REFERRAL", en_resp)
        self.assertIn("108", en_resp)
        self.assertIn("108", mr_resp)

    def test_empty_query_returns_validation_message(self) -> None:
        response = cli.format_response("   ", self.records)
        self.assertIn("non-empty", response)

    def test_load_missing_file_raises(self) -> None:
        with self.assertRaises(FileNotFoundError):
            cli.load_knowledge(Path("does_not_exist.json"))


if __name__ == "__main__":
    unittest.main()
