/**
 * IA_SPEC §5、§6 D-6、AC-08：禁用「合化」及同義詞（化氣格、化神、合而不化）。
 * 一、src 全部檔案（含註解、任何副檔名）逐字掃描。
 * 二、Prompt 實際輸出（system＋user）逐字掃描：防止文案以字串拼接繞過第一部分。
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { pairRequest, singleRequest, type PromptRequest } from '../src/lib/prompt'
import { LENS_IDS } from '../src/lib/relationshipLens'
import { analyzePair, type PersonRef } from '../src/lib/synastry'
import { randomCharts } from './calibration'

const BANNED = /合化|化氣格|化神|合而不化/

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })
}

function expectClean(req: PromptRequest, where: string) {
  expect(req.system, `${where} system`).not.toMatch(BANNED)
  expect(req.user, `${where} user`).not.toMatch(BANNED)
}

describe('src 全部檔案零禁詞', () => {
  const files = walk(join(import.meta.dirname, '../src'))

  it('有掃到檔案（防止路徑錯誤而空轉）', () => {
    expect(files.length).toBeGreaterThan(0)
  })

  it('src/**/* 不含「合化」「化氣格」「化神」「合而不化」', () => {
    for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(BANNED)
  })
})

describe('Prompt 實際輸出零禁詞（隨機 50 張盤）', () => {
  const people: PersonRef[] = randomCharts(50, 20261214).map((chart, i) => ({ id: `p${i}`, name: `測試${i}`, chart }))

  it('單人 Prompt', () => {
    for (const p of people) expectClean(singleRequest(p), p.name)
  })

  it('雙人 Prompt（四種視角輪替）', () => {
    for (let i = 0; i < people.length - 1; i++) {
      const lens = LENS_IDS[i % LENS_IDS.length]
      expectClean(pairRequest(analyzePair(people[i], people[i + 1]), lens), `${people[i].name}×${people[i + 1].name}／${lens}`)
    }
  })

  // IA_SPEC §8.1 第 5 步：natalRequest／dayunRequest／liunianRequest 完成後在此各加一個 it，
  // 同樣對這 50 張盤呼叫 expectClean。
})
