import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { BuiltinWire } from './wire.js';

const rawRelease: unknown = JSON.parse(await readFile('data/builtin.json', 'utf8'));
const release = BuiltinWire.parse(rawRelease);
const providers = release.config.providerConfigRules;
const rules = release.config.modelConfigRules;

describe('upstream v3.17.1 catalog revision 43', () => {
  it('preserves the reviewed upstream content with only account providers removed', () => {
    // 用户裁决改为完整上游目录；固定 a60ba6a7 的 JSON 仅删除两组账号规则。
    // 内容指纹同时保护顺序、参数映射和历史兼容规则，不能重新套用 revision 35 的裁剪。
    expect(release.revision).toBe(43);
    expect(createHash('sha256').update(JSON.stringify(rawRelease)).digest('hex')).toBe(
      '864d0e3c68ed252c16ad18381a39f921102f38ecade0a341f602419f1b676f70',
    );
    expect(providers.providerRules).toEqual([]);
    expect(rules.builtinProviderModelRules).toEqual([]);
  });

  it('retains API-key plans and the upstream template order', () => {
    const ids = providers.templateRules.map(
      (template: { templateId: string }) => template.templateId,
    );
    expect(ids).toHaveLength(34);
    expect(ids.slice(0, 4)).toEqual([
      'zai-api',
      'zai-standard-api',
      'bigmodel-api',
      'bigmodel-standard-api',
    ]);
    expect(ids).toEqual(
      expect.arrayContaining([
        'kimi-code-cn',
        'kimi-code-intl',
        'minimax-m-plan-cn',
        'qwen-coding-plan-cn',
        'volcengine-agent-plan',
        'stepfun-step-plan',
        'siliconflow-cn',
        'opencode-go-chat',
        'opencode-go-messages',
        'opencode-go-responses',
      ]),
    );
  });

  it('covers every selectable model without dropping upstream compatibility entries', () => {
    const modelRules = rules.templateModelRules as { templateId: string; modelId: string }[];
    const identities = modelRules.map((rule) => `${rule.templateId}/${rule.modelId}`);
    expect(modelRules).toHaveLength(316);
    expect(new Set(identities).size).toBe(identities.length);
    const members = (
      providers.templateRules as { templateId: string; config: { builtinModelIds: string[] } }[]
    ).flatMap((template) =>
      template.config.builtinModelIds.map((modelId) => `${template.templateId}/${modelId}`),
    ) as string[];
    expect(members).toHaveLength(314);
    expect(new Set(members).size).toBe(members.length);
    for (const member of members) expect(identities).toContain(member);
    expect(identities.filter((id) => !members.includes(id)).sort()).toEqual([
      'bigmodel-api/GLM-5-Turbo',
      'zai-api/GLM-5-Turbo',
    ]);
  });

  it('keeps model and request matcher expressions executable', () => {
    for (const rule of [
      ...(rules.modelRules as { modelMatch: string }[]),
      ...(rules.modelApiRules as { modelMatch: string }[]),
      ...(rules.providerSiteRules as { modelMatch: string }[]),
    ] as { modelMatch: string; apiTypeMatch?: string; baseUrlMatch?: string }[]) {
      for (const expression of [rule.modelMatch, rule.apiTypeMatch, rule.baseUrlMatch]) {
        if (expression) expect(() => new RegExp(`^(?:${expression})$`, 'i')).not.toThrow();
      }
    }
  });
});
