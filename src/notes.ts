import { runAppleScript, runJXA } from "./applescript";

export interface NoteFolder {
  id: string;
  name: string;
  account: string;
}

export interface NoteSummary {
  id: string;
  name: string;
  folder: string;
  creationDate: string;
  modificationDate: string;
}

export interface NoteDetail extends NoteSummary {
  body: string;
  plaintext: string;
}

export async function listFolders(): Promise<NoteFolder[]> {
  const result = await runJXA(`
    const app = Application('Notes');
    const folders = [];
    const accounts = app.accounts();
    for (const account of accounts) {
      const acctName = account.name();
      const flds = account.folders();
      for (const f of flds) {
        folders.push({
          id: f.id(),
          name: f.name(),
          account: acctName
        });
      }
    }
    JSON.stringify(folders);
  `);
  return JSON.parse(result);
}

export async function listNotes(
  folderName?: string,
  limit: number = 50
): Promise<NoteSummary[]> {
  const folderFilter = folderName
    ? `const folder = app.folders.byName(${JSON.stringify(folderName)});
       const allNotes = folder.notes();`
    : `const allNotes = app.notes();`;

  const result = await runJXA(`
    const app = Application('Notes');
    ${folderFilter}
    const notes = [];
    const count = Math.min(allNotes.length, ${limit});
    for (let i = 0; i < count; i++) {
      const n = allNotes[i];
      notes.push({
        id: n.id(),
        name: n.name(),
        folder: n.container().name(),
        creationDate: n.creationDate().toISOString(),
        modificationDate: n.modificationDate().toISOString()
      });
    }
    JSON.stringify(notes);
  `);
  return JSON.parse(result);
}

export async function getNote(noteName: string): Promise<NoteDetail> {
  const result = await runJXA(`
    const app = Application('Notes');
    const allNotes = app.notes.whose({name: ${JSON.stringify(noteName)}})();
    if (allNotes.length === 0) {
      throw new Error('Note not found: ' + ${JSON.stringify(noteName)});
    }
    const n = allNotes[0];
    JSON.stringify({
      id: n.id(),
      name: n.name(),
      folder: n.container().name(),
      creationDate: n.creationDate().toISOString(),
      modificationDate: n.modificationDate().toISOString(),
      body: n.body(),
      plaintext: n.plaintext()
    });
  `);
  return JSON.parse(result);
}

export async function getNoteById(noteId: string): Promise<NoteDetail> {
  const result = await runJXA(`
    const app = Application('Notes');
    const n = app.notes.byId(${JSON.stringify(noteId)});
    JSON.stringify({
      id: n.id(),
      name: n.name(),
      folder: n.container().name(),
      creationDate: n.creationDate().toISOString(),
      modificationDate: n.modificationDate().toISOString(),
      body: n.body(),
      plaintext: n.plaintext()
    });
  `);
  return JSON.parse(result);
}

export async function createNote(
  title: string,
  body: string,
  folderName?: string
): Promise<NoteSummary> {
  const htmlBody = `<h1>${escapeHtml(title)}</h1><br>${body}`;
  const folder = folderName
    ? `app.folders.byName(${JSON.stringify(folderName)})`
    : `app.defaultAccount().defaultFolder()`;

  const result = await runJXA(`
    const app = Application('Notes');
    const folder = ${folder};
    const note = app.Note({
      name: ${JSON.stringify(title)},
      body: ${JSON.stringify(htmlBody)}
    });
    folder.notes.push(note);
    const n = folder.notes[0];
    JSON.stringify({
      id: n.id(),
      name: n.name(),
      folder: n.container().name(),
      creationDate: n.creationDate().toISOString(),
      modificationDate: n.modificationDate().toISOString()
    });
  `);
  return JSON.parse(result);
}

export async function searchNotes(query: string): Promise<NoteSummary[]> {
  const result = await runJXA(`
    const app = Application('Notes');
    const allNotes = app.notes();
    const query = ${JSON.stringify(query.toLowerCase())};
    const matches = [];
    for (const n of allNotes) {
      const name = n.name().toLowerCase();
      let plaintext = '';
      try { plaintext = n.plaintext().toLowerCase(); } catch(e) {}
      if (name.includes(query) || plaintext.includes(query)) {
        matches.push({
          id: n.id(),
          name: n.name(),
          folder: n.container().name(),
          creationDate: n.creationDate().toISOString(),
          modificationDate: n.modificationDate().toISOString()
        });
      }
      if (matches.length >= 25) break;
    }
    JSON.stringify(matches);
  `);
  return JSON.parse(result);
}

export async function updateNote(
  noteName: string,
  newBody: string
): Promise<NoteSummary> {
  const result = await runJXA(`
    const app = Application('Notes');
    const allNotes = app.notes.whose({name: ${JSON.stringify(noteName)}})();
    if (allNotes.length === 0) {
      throw new Error('Note not found: ' + ${JSON.stringify(noteName)});
    }
    const n = allNotes[0];
    n.body = ${JSON.stringify(newBody)};
    JSON.stringify({
      id: n.id(),
      name: n.name(),
      folder: n.container().name(),
      creationDate: n.creationDate().toISOString(),
      modificationDate: n.modificationDate().toISOString()
    });
  `);
  return JSON.parse(result);
}

export async function deleteNote(noteName: string): Promise<void> {
  await runJXA(`
    const app = Application('Notes');
    const allNotes = app.notes.whose({name: ${JSON.stringify(noteName)}})();
    if (allNotes.length === 0) {
      throw new Error('Note not found: ' + ${JSON.stringify(noteName)});
    }
    app.delete(allNotes[0]);
  `);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
