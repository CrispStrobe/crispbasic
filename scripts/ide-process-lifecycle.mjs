// SPDX-License-Identifier: BSD-3-Clause
// Linux verifier subprocesses must be spawned with detached: true. Their
// process group remains ours to stop after the group leader has exited.
const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

export function observeProcess(child) {
    const completion = new Promise((resolve, reject) => {
        child.once('error', reject);
        child.once('close', (code, signal) => resolve({code, signal}));
    });
    // A launch error can arrive while a different evidence predicate is being
    // awaited. Preserve the rejection for callers without an unhandled reject.
    completion.catch(() => {});
    return {child, completion};
}

export async function waitForProcessClose(result, timeout = 10000, label = 'subprocess and its output streams to close') {
    let timer;
    try {
        return await Promise.race([result.completion, new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error('Timed out waiting for ' + label)), timeout);
        })]);
    } finally { clearTimeout(timer); }
}

function signalGroup(pid, signal) {
    try { process.kill(-pid, signal); return true; }
    catch (error) { if (error.code === 'ESRCH') return false; throw error; }
}

export async function stopOwnedProcess(result, {grace = 1000, closeTimeout = 1000} = {}) {
    const pid = result.child.pid;
    if (Number.isInteger(pid) && pid > 0 && signalGroup(pid, 'SIGTERM')) {
        const end = Date.now() + grace;
        while (Date.now() < end && signalGroup(pid, 0)) await delay(Math.min(25, Math.max(1, end - Date.now())));
        // Descendants may ignore TERM or retain no captured descriptors. Do
        // not use the leader's exitCode or close event as group liveness.
        if (signalGroup(pid, 0)) signalGroup(pid, 'SIGKILL');
    }
    return waitForProcessClose(result, closeTimeout, 'owned subprocess output streams to close after cleanup');
}
