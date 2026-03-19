#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import {
  listFolders,
  listNotes,
  getNote,
  getNoteById,
  createNote,
  searchNotes,
  updateNote,
  deleteNote,
} from "./notes";

const server = new McpServer({
  name: "apple-notes",
  version: "1.0.0",
});

// List all folders
server.tool("list_folders", "List all folders in Apple Notes", {}, async () => {
  try {
    const folders = await listFolders();
    return {
      content: [{ type: "text", text: JSON.stringify(folders, null, 2) }],
    };
  } catch (error: any) {
    return { content: [{ type: "text", text: `Error: ${error.message}` }], isError: true };
  }
});

// List notes
server.tool(
  "list_notes",
  "List notes in Apple Notes, optionally filtered by folder",
  {
    folder: z.string().optional().describe("Folder name to filter by"),
    limit: z.number().optional().default(50).describe("Max notes to return (default 50)"),
  },
  async ({ folder, limit }) => {
    try {
      const notes = await listNotes(folder, limit);
      return {
        content: [{ type: "text", text: JSON.stringify(notes, null, 2) }],
      };
    } catch (error: any) {
      return { content: [{ type: "text", text: `Error: ${error.message}` }], isError: true };
    }
  }
);

// Get a note by name
server.tool(
  "get_note",
  "Get the full content of a note by its name",
  {
    name: z.string().describe("The name/title of the note"),
  },
  async ({ name }) => {
    try {
      const note = await getNote(name);
      return {
        content: [{ type: "text", text: JSON.stringify(note, null, 2) }],
      };
    } catch (error: any) {
      return { content: [{ type: "text", text: `Error: ${error.message}` }], isError: true };
    }
  }
);

// Get a note by ID
server.tool(
  "get_note_by_id",
  "Get the full content of a note by its unique ID",
  {
    id: z.string().describe("The unique ID of the note"),
  },
  async ({ id }) => {
    try {
      const note = await getNoteById(id);
      return {
        content: [{ type: "text", text: JSON.stringify(note, null, 2) }],
      };
    } catch (error: any) {
      return { content: [{ type: "text", text: `Error: ${error.message}` }], isError: true };
    }
  }
);

// Create a note
server.tool(
  "create_note",
  "Create a new note in Apple Notes",
  {
    title: z.string().describe("The title of the note"),
    body: z.string().describe("The body content (HTML supported)"),
    folder: z.string().optional().describe("Folder to create the note in (uses default if omitted)"),
  },
  async ({ title, body, folder }) => {
    try {
      const note = await createNote(title, body, folder);
      return {
        content: [{ type: "text", text: JSON.stringify(note, null, 2) }],
      };
    } catch (error: any) {
      return { content: [{ type: "text", text: `Error: ${error.message}` }], isError: true };
    }
  }
);

// Search notes
server.tool(
  "search_notes",
  "Search notes by keyword in title or body",
  {
    query: z.string().describe("Search query"),
  },
  async ({ query }) => {
    try {
      const notes = await searchNotes(query);
      return {
        content: [{ type: "text", text: JSON.stringify(notes, null, 2) }],
      };
    } catch (error: any) {
      return { content: [{ type: "text", text: `Error: ${error.message}` }], isError: true };
    }
  }
);

// Update a note
server.tool(
  "update_note",
  "Update the body content of an existing note",
  {
    name: z.string().describe("The name/title of the note to update"),
    body: z.string().describe("The new body content (HTML supported)"),
  },
  async ({ name, body }) => {
    try {
      const note = await updateNote(name, body);
      return {
        content: [{ type: "text", text: JSON.stringify(note, null, 2) }],
      };
    } catch (error: any) {
      return { content: [{ type: "text", text: `Error: ${error.message}` }], isError: true };
    }
  }
);

// Delete a note
server.tool(
  "delete_note",
  "Delete a note by name (moves to Recently Deleted)",
  {
    name: z.string().describe("The name/title of the note to delete"),
  },
  async ({ name }) => {
    try {
      await deleteNote(name);
      return {
        content: [{ type: "text", text: `Note "${name}" deleted successfully.` }],
      };
    } catch (error: any) {
      return { content: [{ type: "text", text: `Error: ${error.message}` }], isError: true };
    }
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Apple Notes MCP server running on stdio");
}

main().catch(console.error);
