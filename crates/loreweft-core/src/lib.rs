//! `loreweft-core`: Local-first vault engine for Loreweft.
//!
//! Provides portable Markdown + YAML frontmatter parsing with stable note IDs,
//! Obsidian-style wikilink extraction, and crash-safe atomic vault file I/O.

pub mod frontmatter;
pub mod links;
pub mod vault;

pub use frontmatter::{NoteFrontmatter, ParsedNote};
pub use links::{extract_wikilinks, WikiLink};
pub use vault::{Vault, VaultError};
