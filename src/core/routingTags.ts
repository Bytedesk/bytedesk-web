// 路由标签 URL 参数（tags）的规范化，规则与访客端 visitor 应用保持一致：
// UID 字符集 [A-Za-z0-9_-]{1,64}、去重后最多 10 个、解码后总长不超过 1024、
// 规范化后累计不超过 640 字符；参数只允许出现一次。
// 非法输入抛错，由调用方决定提示方式；返回空数组表示"无路由标签"。
export const ROUTING_TAGS_URL_PARAM = "tags";
export const ROUTING_TAGS_MAX_COUNT = 10;
export const ROUTING_TAGS_MAX_INPUT_LENGTH = 1024;
export const ROUTING_TAGS_MAX_TOTAL_LENGTH = 640;

export const normalizeRoutingTags = (input: unknown): string[] => {
  const raw = typeof input === "string" ? input : "";
  if (raw.length > ROUTING_TAGS_MAX_INPUT_LENGTH) {
    throw new Error("Invalid routing tags");
  }

  const tags = new Set<string>();
  for (const rawTag of raw.split(",")) {
    const tag = rawTag.trim();
    if (!tag) continue;
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(tag)) {
      throw new Error("Invalid routing tags");
    }
    tags.add(tag);
    if (tags.size > ROUTING_TAGS_MAX_COUNT) {
      throw new Error("Invalid routing tags");
    }
  }

  const result = Array.from(tags);
  if (result.reduce((length, tag) => length + tag.length, 0) > ROUTING_TAGS_MAX_TOTAL_LENGTH) {
    throw new Error("Invalid routing tags");
  }
  return result;
};
