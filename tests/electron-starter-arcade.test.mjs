// SPDX-License-Identifier: BSD-3-Clause
import assert from 'node:assert/strict';
import test from 'node:test';
import {runBasic} from './helpers/electron-starter.mjs';

const lines = result => result.text.trim().split(/\r?\n/).map(line => line.replace(/\s/g, ''));

test('starter lander: landing rewards speed, refuels and takes off at the same pad', async t => {
    const result = await runBasic(t, 'marslander', `
PROCsetup:PROCnew
x=315:y=187:vx=0:vy=-10:fuel=40
PROCphysics(0.1)
PRINT status%;",";score%;",";fuel;",";targetpad%;",";deliveries%
PRINT y=186 AND vy=0 AND vx=0
PROCtakeoff
PRINT status%;",";landing%;",";fuel;",";targetpad%
PRINT x=315 AND y=192 AND vy>0
PROCphysics(0.02)
PRINT status%=0 AND y>192 AND fuel<70
PRINT FNreward(0,0,0)=5000
PRINT FNreward(10,0,0)>FNreward(20,0,0)
PRINT FNreward(20,0,0)>FNreward(20,10,0)
`);
    assert.deepEqual(lines(result), ['1,3760,70,2,1', '-1', '0,2,70,2', '-1', '-1', '-1', '-1', '-1']);
});

test('starter lander: same-site return cannot farm score or fuel; next pad completes the trip', async t => {
    const result = await runBasic(t, 'marslander', `
PROCsetup:PROCnew
x=315:y=187:vx=0:vy=-10:fuel=40
PROCphysics(0.1)
saved%=score%
PROCtakeoff
x=315:y=187:vx=0:vy=-10:thrusttime=0
PROCphysics(0.1)
PRINT status%;",";fuel;",";deliveries%;",";targetpad%
PRINT score%=saved% AND award%=0
PROCtakeoff
x=912:y=242:vx=0:vy=-10:thrusttime=0:fuel=82
PROCphysics(0.1)
PRINT status%;",";fuel;",";deliveries%;",";targetpad%
PRINT score%>saved% AND lastlandx=912
`);
    assert.deepEqual(lines(result), ['3,70,1,2', '-1', '1,100,2,1', '-1']);
});

test('starter lander: pause freezes physics and controls; historical tilt aliases work', async t => {
    const result = await runBasic(t, 'marslander', `
PROCsetup:PROCnew
paused%=TRUE
PROCcontrol("x"):PROCcontrol(" "):PROCphysics(1)
PRINT x=315 AND y=820 AND fuel=100 AND angle=0 AND thrusttime=0
paused%=FALSE
PROCcontrol("x"):PRINT angle=7
PROCcontrol("y"):PRINT angle=0
x=315:y=186.5:vx=0:vy=-48
PROCphysics(0.02)
PRINT status%=1
PROCnew
x=315:y=186.5:vx=0:vy=-50
PROCphysics(0.02)
PRINT status%=2
`);
    assert.deepEqual(lines(result), Array(5).fill('-1'));
});

test('starter bugzap: visible long beam catches a bug crossing horizontally between frames', async t => {
    const result = await runBasic(t, 'bugzap', `
PROCsetup:PROCnew
bugx=500:bugy=500:bugdir%=1:bugspeed=1000
shot%=TRUE:boltx=640:bolty=610
PROCphysics(0.3)
PRINT score%;",";round%;",";hits%;",";best%
PROCnew
bugx=500:bugy=500:bugdir%=1:bugspeed=1000
shot%=TRUE:boltx=640:bolty=900
PROCphysics(0.3)
PRINT score%;",";round%;",";hits%
`);
    assert.deepEqual(lines(result), ['25,2,1,25', '0,1,0']);
});

test('starter bugzap: shot count, hit rate, best score and pause remain consistent', async t => {
    const result = await runBasic(t, 'bugzap', `
PROCsetup:PROCnew
launcher=640:bugx=640:bugy=500:bugspeed=0
PROCfire:PROCfire
PRINT shots%;",";FNaccuracy
bolty=400:PROCphysics(0.3)
PRINT shots%;",";hits%;",";FNaccuracy;",";best%
PROCfire
PRINT shots%;",";FNaccuracy
paused%=TRUE
savedx=bugx:savedtip=bolty:savedlauncher=launcher
PROCcontrol("x"):PROCfire:PROCphysics(1)
PRINT bugx=savedx AND bolty=savedtip AND launcher=savedlauncher AND shots%=2
PROCnew
PRINT score%;",";shots%;",";hits%;",";best%;",";FNaccuracy
PROCcontrol("z"):PRINT direction%=-1
PROCcontrol("x"):PRINT direction%=1
`);
    assert.deepEqual(lines(result), ['1,0', '1,1,100,25', '2,50', '-1', '0,0,0,25,100', '-1', '-1']);
});
