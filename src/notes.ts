import { runAppleScript, runJXA } from "./applescript";

export interface NoteFolder {
  id: string;
  name: string;
  account: string;
  smart: boolean;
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
        const fid = f.id();
        // Notes' scripting dictionary exposes no "is smart folder" flag, so we
        // infer it from behaviour: a Smart Folder *shows* notes whose real
        // container is a different (regular) folder, whereas a regular folder
        // contains notes whose container is itself. Empty folders cannot be
        // classified this way and are reported as smart: false.
        let smart = false;
        try {
          const fnotes = f.notes();
          if (fnotes.length > 0 && fnotes[0].container().id() !== fid) {
            smart = true;
          }
        } catch (e) { /* fall back to smart: false */ }
        folders.push({
          id: fid,
          name: f.name(),
          account: acctName,
          smart: smart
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
    const seen = {};
    // app.notes() enumerates notes across every container, including Smart
    // Folders, so a note that also lives in a Smart Folder is returned more
    // than once. Dedupe by note id and apply the limit to unique notes.
    const total = allNotes.length;
    for (let i = 0; i < total && notes.length < ${limit}; i++) {
      const n = allNotes[i];
      const id = n.id();
      if (seen[id]) continue;
      seen[id] = true;
      notes.push({
        id: id,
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
    const seen = {};
    for (const n of allNotes) {
      const id = n.id();
      if (seen[id]) continue; // skip notes surfaced again via a Smart Folder
      seen[id] = true;
      const name = n.name().toLowerCase();
      let plaintext = '';
      try { plaintext = n.plaintext().toLowerCase(); } catch(e) {}
      if (name.includes(query) || plaintext.includes(query)) {
        matches.push({
          id: id,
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
  newBody: string,
  newTitle?: string
): Promise<NoteSummary> {
  // Apple Notes derives a note's title from the first line of its body, so
  // simply replacing the whole body renames the note to whatever the new
  // first line is. To keep the note's identity stable, we re-prepend the
  // title as an <h1> (the same convention createNote uses). By default we
  // preserve the note's existing title; pass newTitle to rename it on purpose.
  const titleExpr =
    newTitle !== undefined ? JSON.stringify(newTitle) : "n.name()";
  const result = await runJXA(`
    const app = Application('Notes');
    const allNotes = app.notes.whose({name: ${JSON.stringify(noteName)}})();
    if (allNotes.length === 0) {
      throw new Error('Note not found: ' + ${JSON.stringify(noteName)});
    }
    const n = allNotes[0];
    const title = ${titleExpr};
    const escapedTitle = String(title)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
    n.body = "<h1>" + escapedTitle + "</h1><br>" + ${JSON.stringify(newBody)};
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
