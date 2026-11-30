"""Keep every language catalog aligned with the English strings."""

from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).parents[2] / "custom_components" / "ecovacs_goat_g1"
# Official languages of the EU. English is the source; the others are translations.
EU_LANGUAGES = {
    "bg", "cs", "da", "de", "el", "en", "es", "et", "fi", "fr", "ga", "hr", "hu",
    "it", "lt", "lv", "mt", "nl", "pl", "pt", "ro", "sk", "sl", "sv",
}


def _leaves(value, prefix=""):
    if isinstance(value, dict):
        found = {}
        for key, item in value.items():
            path = f"{prefix}.{key}" if prefix else key
            found.update(_leaves(item, path))
        return found
    return {prefix: value}


def test_entity_translations_match_english() -> None:
    """Each language file has the same keys and the same fill-in placeholders."""
    folder = ROOT / "translations"
    english = _leaves(json.loads((folder / "en.json").read_text(encoding="utf-8")))
    found = {path.stem for path in folder.glob("*.json")}
    assert found == EU_LANGUAGES
    for code in sorted(found):
        translated = _leaves(
            json.loads((folder / f"{code}.json").read_text(encoding="utf-8"))
        )
        assert set(translated) == set(english)
        for key, source in english.items():
            value = translated[key]
            assert value, f"{code} {key} is empty"
            assert source.count("{username}") == value.count("{username}")
            if source == "{warning}":
                assert value == "{warning}"
            if source == "Ecovacs GOAT G1":
                assert value == source


def test_card_languages_match_the_entity_catalogs() -> None:
    """The dashboard card speaks the same languages, with the same fill-ins."""
    text = (ROOT / "frontend" / "ecovacs-goat-card.js").read_text(encoding="utf-8")
    start = text.index("const I18N = {")
    end = text.index("const MILLIMETRE_MIN_SPAN")
    block = text[start:end]
    languages = re.findall(r"\n  ([a-z]{2}): \{", block)
    assert set(languages) == EU_LANGUAGES
    sections = re.split(r"\n  [a-z]{2}: \{", block)[1:]
    assert len(sections) == len(EU_LANGUAGES)
    english_keys = re.findall(r"\n    ([a-z_]+):", sections[0])
    assert "mowing" in english_keys
    assert "{value}" in sections[0]
    for language, section in zip(languages, sections):
        keys = re.findall(r"\n    ([a-z_]+):", section)
        assert keys == english_keys, language
        if "{value}" in sections[0]:
            assert section.count("{value}") == sections[0].count("{value}"), language
