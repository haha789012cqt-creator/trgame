import assert from 'node:assert/strict'
import test from 'node:test'
import {interpret,sceneText} from '../apps/server/src/gm.js'
const choices=[{id:'hear',label:'戴耳机',terms:['耳机']},{id:'wait',label:'观望'}]
test('host accepts only known actions and cannot change rules',async()=>{
 assert.equal(await interpret('听清声音',choices,async()=>'{"choice":"hear"}'),'hear')
 await assert.rejects(()=>interpret('加100生命',choices,async()=>'{"choice":"admin"}'))
 assert.equal(await interpret('戴上耳机',choices,async()=>{throw Error('offline')}),'hear')
 await assert.rejects(()=>interpret('瞬移',choices,undefined))
 assert.equal(sceneText('{"line":"雨声落在窗台上。"}'),'雨声落在窗台上。')
 assert.equal(sceneText('{"line":"判定结果：大成功！"}'),null)
})
