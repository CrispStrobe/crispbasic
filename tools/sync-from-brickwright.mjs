#!/usr/bin/env node
// Bring later Brickwright commits to packages/crisp-basic into this repository,
// incrementally and deterministically, keeping their history.
//
// During the transition, Brickwright's packages/crisp-basic/ is the source of
// truth. This repository keeps two lines:
//
//   brickwright-mirror  the package's history split out of Brickwright, and
//                       nothing else. Every commit is derived from one
//                       Brickwright commit by a pure function: same tree (the
//                       package subtree), same author, committer, dates and
//                       message, and parents rewritten to their own derived
//                       commits. Re-running the split on any Brickwright ref
//                       that contains the earlier commits therefore reproduces
//                       the existing mirror commits byte for byte (same SHAs)
//                       and appends only the new ones.
//   main                brickwright-mirror merged with repository-only files
//                       (.github/, tools/). Those paths do not exist in the
//                       Brickwright package, so merging the mirror never
//                       conflicts with them.
//
// Usage:
//   node tools/sync-from-brickwright.mjs --brickwright <clone> --ref <ref> [--merge]
//
//   --brickwright <dir>  a Brickwright clone (a blobless clone is fine; blobs
//                        for the new commits are fetched on demand). The split
//                        writes only commit objects there, never refs.
//   --ref <ref>          the Brickwright commit/branch to mirror up to, e.g.
//                        origin/main or origin/integ/followup-lanes-20261128.
//   --merge              also merge the updated mirror into the current
//                        branch (normally main) with a merge commit.
//
// Refusals (nothing is written to this repository):
//   - the split of <ref> does not contain the current brickwright-mirror head,
//     i.e. <ref> lacks commits already mirrored, or history was rewritten;
//   - the split head's tree differs from <ref>:packages/crisp-basic.
//
// Then push both: git push origin brickwright-mirror main
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';

const PREFIX = 'packages/crisp-basic';
const MIRROR = 'brickwright-mirror';
const here = resolve(import.meta.dirname, '..');

const args = process.argv.slice(2);
const opt = name => {
    const i = args.indexOf(name);
    if (i === -1) return undefined;
    if (!args[i + 1] || args[i + 1].startsWith('--')) throw new Error(`${name} needs a value`);
    return args[i + 1];
};
const bwDir = opt('--brickwright');
const ref = opt('--ref');
const merge = args.includes('--merge');
if (!bwDir || !ref) {
    console.error('usage: node tools/sync-from-brickwright.mjs --brickwright <clone> --ref <ref> [--merge]');
    process.exit(2);
}

const run = (dir, argv, {env, input, ok = false} = {}) => {
    try {
        return execFileSync('git', ['-C', dir, ...argv], {
            encoding: 'utf8', env: env ? {...process.env, ...env} : process.env,
            input, maxBuffer: 256 << 20, stdio: ['pipe', 'pipe', ok ? 'ignore' : 'inherit']
        });
    } catch (error) {
        if (ok) return null;
        throw error;
    }
};
const bw = (argv, o) => run(bwDir, argv, o);
const me = (argv, o) => run(here, argv, o);

// ---- 1. the deterministic split -------------------------------------------
const lines = bw(['rev-list', '--parents', '--simplify-merges', '--topo-order', '--reverse', ref, '--', PREFIX])
    .split('\n').filter(Boolean);
const map = new Map();
const treeOf = c => bw(['rev-parse', `${c}^{tree}`]).trim();
const isAncestor = (a, b) => run(bwDir, ['merge-base', '--is-ancestor', a, b], {ok: true}) !== null;
for (const line of lines) {
    const [commit, ...parents] = line.split(' ');
    const tree = run(bwDir, ['rev-parse', '--verify', '-q', `${commit}:${PREFIX}`], {ok: true})?.trim() || null;
    let mapped = [];
    for (const p of parents) {
        const q = map.get(p);
        if (q && !mapped.includes(q)) mapped.push(q);
    }
    if (!tree) { if (mapped.length) map.set(commit, mapped[0]); continue; }
    if (mapped.length === 1 && treeOf(mapped[0]) === tree) { map.set(commit, mapped[0]); continue; }
    if (mapped.length > 1) {
        // A parent that is an ancestor of another parent adds no history.
        mapped = mapped.filter(p => !mapped.some(o => o !== p && isAncestor(p, o)));
        if (mapped.length === 1 && treeOf(mapped[0]) === tree) { map.set(commit, mapped[0]); continue; }
    }
    const fields = bw(['show', '-s', '--format=%an%x00%ae%x00%aD%x00%cn%x00%ce%x00%cD%x00%B', commit]);
    const [an, ae, ad, cn, ce, cd, ...rest] = fields.split('\0');
    const message = rest.join('\0');
    const derived = bw(['commit-tree', tree, ...mapped.flatMap(p => ['-p', p])], {
        input: message,
        env: {GIT_AUTHOR_NAME: an, GIT_AUTHOR_EMAIL: ae, GIT_AUTHOR_DATE: ad,
            GIT_COMMITTER_NAME: cn, GIT_COMMITTER_EMAIL: ce, GIT_COMMITTER_DATE: cd}
    }).trim();
    map.set(commit, derived);
}
const last = bw(['rev-list', '-1', ref, '--', PREFIX]).trim();
const head = map.get(last);
if (!head) { console.error(`${ref} has no ${PREFIX} history; nothing to mirror.`); process.exit(1); }
const want = bw(['rev-parse', `${ref}:${PREFIX}`]).trim();
if (treeOf(head) !== want) throw new Error(`split head ${head} tree differs from ${ref}:${PREFIX}; refusing`);

// ---- 2. it must extend what is already mirrored -----------------------------
const old = me(['rev-parse', '--verify', '-q', `refs/heads/${MIRROR}`], {ok: true})?.trim()
    || me(['rev-parse', '--verify', '-q', `refs/remotes/origin/${MIRROR}`], {ok: true})?.trim();
if (old) {
    const present = run(bwDir, ['cat-file', '-e', `${old}^{commit}`], {ok: true}) !== null;
    if (!present || !isAncestor(old, head)) {
        throw new Error(`the split of ${ref} (${head}) does not extend ${MIRROR} (${old}). `
            + `Either ${ref} lacks commits already mirrored, or Brickwright history was rewritten. Nothing was written.`);
    }
}
const bwSha = bw(['rev-parse', `${ref}^{commit}`]).trim();
if (old === head) { console.log(`${MIRROR} is already at ${head} (Brickwright ${bwSha}).`); process.exit(0); }

// ---- 3. make the objects transferable, then fetch them ---------------------
// A blobless clone lacks the package blobs; fetch exactly the missing ones.
// The whole mirrored history, not just the new range: pack-objects reads the
// already-mirrored trees as delta bases, and a missing base aborts the fetch.
const missing = bw(['rev-list', '--objects', '--missing=print', head])
    .split('\n').filter(l => l.startsWith('?')).map(l => l.slice(1));
if (missing.length) {
    bw(['-c', 'fetch.negotiationAlgorithm=noop', 'fetch', '-q', '--no-tags', '--no-write-fetch-head',
        '--recurse-submodules=no', '--filter=blob:none', '--stdin', 'origin'], {input: missing.join('\n') + '\n'});
}
me(['fetch', '-q', '--no-tags', resolve(bwDir), head]);
me(['update-ref', `refs/heads/${MIRROR}`, head, ...(old ? [old] : [])]);
const count = me(['rev-list', '--count', head, ...(old ? [`^${old}`] : [])]).trim();
console.log(`${MIRROR}: ${old || '(new)'} -> ${head} (+${count} commits, Brickwright ${bwSha})`);

if (merge) {
    me(['merge', '--no-ff', '--no-edit', '-m',
        `Merge Brickwright ${PREFIX} up to ${bwSha}\n\nMirror head ${head}, produced by tools/sync-from-brickwright.mjs.`, MIRROR]);
    console.log(`merged into ${me(['rev-parse', '--abbrev-ref', 'HEAD']).trim()}. Next: git push origin ${MIRROR} HEAD`);
} else {
    console.log(`Next: git merge --no-ff ${MIRROR} && git push origin ${MIRROR} HEAD`);
}
