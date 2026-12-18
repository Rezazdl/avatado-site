// GitHub client for the Avatado admin.
// Reads the site's files and writes every change as ONE commit through the Git Data API
// (blobs -> tree -> commit -> move the branch), so a publish is all or nothing.

const enc = new TextEncoder();

export class GitHubError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

/** Base64 of a string, Uint8Array or Blob (large files are read in one go by the browser, not in JS loops). */
export async function toBase64(content) {
  const blob = content instanceof Blob ? content : new Blob([typeof content === 'string' ? enc.encode(content) : content]);
  const url = await new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
  return String(url).slice(String(url).indexOf(',') + 1);
}

export function createGitHub({ token, repo, branch = 'main', api = 'https://api.github.com' }) {
  const base = `${api.replace(/\/$/, '')}/repos/${repo}`;

  async function call(path, { method = 'GET', body, raw = false } = {}) {
    let res;
    try {
      res = await fetch(path.startsWith('http') ? path : base + path, {
        method,
        cache: 'no-store',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: raw ? 'application/vnd.github.raw' : 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          ...(body ? { 'Content-Type': 'application/json' } : {})
        },
        body: body ? JSON.stringify(body) : undefined
      });
    } catch (e) {
      throw new GitHubError('اتصال به گیت‌هاب برقرار نشد. اینترنت را بررسی کنید.', 0);
    }
    if (!res.ok) {
      let msg = '';
      try { msg = (await res.json()).message || ''; } catch { /* not json */ }
      throw new GitHubError(explain(res.status, msg), res.status);
    }
    if (raw) return res;
    return res.status === 204 ? null : res.json();
  }

  function explain(status, msg) {
    if (status === 401) return 'توکن گیت‌هاب معتبر نیست یا منقضی شده است.';
    if (status === 403 && /rate limit/i.test(msg)) return 'محدودیت درخواست گیت‌هاب پر شده است؛ چند دقیقه بعد دوباره امتحان کنید.';
    if (status === 403) return 'این توکن اجازهٔ نوشتن در مخزن سایت را ندارد.';
    if (status === 404) return 'مخزن یا فایل پیدا نشد (نام مخزن و دسترسی توکن را بررسی کنید).';
    if (status === 409 || status === 422) return msg && /fast forward|not a fast/i.test(msg)
      ? 'سایت همین الان از جای دیگری تغییر کرده است. صفحه را تازه کنید و دوباره منتشر کنید.'
      : (msg || 'گیت‌هاب درخواست را نپذیرفت.');
    return msg || `خطای گیت‌هاب (${status})`;
  }

  const enc1 = (p) => p.split('/').map(encodeURIComponent).join('/');

  return {
    repo, branch,

    /** Repository info; .permissions.push says whether the token may publish. */
    info: () => call(''),

    headSha: async () => (await call(`/git/ref/heads/${enc1(branch)}`)).object.sha,

    /** All files of a commit: [{ path, sha, size, type }]. */
    async files(commitSha) {
      const commit = await call(`/git/commits/${commitSha}`);
      const tree = await call(`/git/trees/${commit.tree.sha}?recursive=1`);
      return tree.tree.filter((e) => e.type === 'blob');
    },

    /** A file's text at a commit (null when it does not exist there). */
    async readText(path, ref) {
      try {
        const res = await call(`/contents/${enc1(path)}?ref=${encodeURIComponent(ref || branch)}`, { raw: true });
        return await res.text();
      } catch (e) {
        if (e.status === 404) return null;
        throw e;
      }
    },

    commits: (count = 30) => call(`/commits?sha=${encodeURIComponent(branch)}&per_page=${count}`),

    /**
     * One commit with all changes. changes: [{ path, content }] to write (string | Uint8Array | Blob),
     * [{ path, remove: true }] to delete. onProgress(done, total) after each uploaded file.
     */
    async commit(changes, message, onProgress) {
      const head = await this.headSha();
      const headCommit = await call(`/git/commits/${head}`);
      const entries = [];
      let done = 0;
      for (const ch of changes) {
        if (ch.remove) {
          entries.push({ path: ch.path, mode: '100644', type: 'blob', sha: null });
        } else {
          const blob = await call('/git/blobs', { method: 'POST', body: { content: await toBase64(ch.content), encoding: 'base64' } });
          entries.push({ path: ch.path, mode: '100644', type: 'blob', sha: blob.sha });
        }
        onProgress?.(++done, changes.length);
      }
      const tree = await call('/git/trees', { method: 'POST', body: { base_tree: headCommit.tree.sha, tree: entries } });
      const commit = await call('/git/commits', { method: 'POST', body: { message, tree: tree.sha, parents: [head] } });
      await call(`/git/refs/heads/${enc1(branch)}`, { method: 'PATCH', body: { sha: commit.sha, force: false } });
      return commit;
    },

    /**
     * Puts the site back to an older commit's files, as a NEW commit (nothing is lost: the newer state stays in history).
     * The admin itself (admin/) stays as it is now.
     */
    async restore(oldSha, message) {
      const head = await this.headSha();
      const [oldFiles, nowFiles, headCommit] = await Promise.all([this.files(oldSha), this.files(head), call(`/git/commits/${head}`)]);
      const keep = (p) => p.startsWith('admin/');
      const entries = [];
      const oldPaths = new Set(oldFiles.map((f) => f.path));
      for (const f of oldFiles) if (!keep(f.path)) entries.push({ path: f.path, mode: f.mode || '100644', type: 'blob', sha: f.sha });
      for (const f of nowFiles) if (!keep(f.path) && !oldPaths.has(f.path)) entries.push({ path: f.path, mode: '100644', type: 'blob', sha: null });
      const tree = await call('/git/trees', { method: 'POST', body: { base_tree: headCommit.tree.sha, tree: entries } });
      const commit = await call('/git/commits', { method: 'POST', body: { message, tree: tree.sha, parents: [head] } });
      await call(`/git/refs/heads/${enc1(branch)}`, { method: 'PATCH', body: { sha: commit.sha, force: false } });
      return commit;
    }
  };
}
