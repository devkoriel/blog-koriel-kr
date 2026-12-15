/** A section of the tags page: its heading and the tags under it. */
export interface TagGroup {
  readonly name: string;
  /** Tag slugs, as `tagSlug` in `src/utils/tags.ts` makes them. */
  readonly slugs: readonly string[];
}

/**
 * The sections of the tags page, in the order they are shown. A tag that no
 * section lists is shown in a last section of its own, so a new tag needs no
 * entry here.
 */
export const TAG_GROUPS: readonly TagGroup[] = [
  {
    name: "Infra and DevOps",
    slugs: [
      "devops",
      "infrastructure",
      "ci-cd",
      "automation",
      "haproxy",
      "bot-protection",
      "linux",
      "ubuntu",
      "gnome",
      "aws-lambda",
      "aws-api-gateway",
      "serverless",
      "serverless-framework",
      "synology",
      "backup",
      "grafana",
      "visualization",
      "tcp",
      "udp",
    ],
  },
  {
    name: "Languages",
    slugs: ["c", "cpp", "cpp11", "go", "python", "gcc"],
  },
  {
    name: "Tools",
    slugs: [
      "vim",
      "vi",
      "ed",
      "ex",
      "em",
      "text-editor",
      "line-editor",
      "slack",
      "slack-bot",
      "telegram",
      "tesla",
      "tessie",
      "teslamate",
      "teslausb",
    ],
  },
  {
    name: "AI",
    slugs: ["ai", "chatgpt", "prompt-engineering"],
  },
  {
    name: "Life and career",
    slugs: [
      "life",
      "career",
      "retrospective",
      "remote-work",
      "english",
      "finance",
      "tax",
      "crypto",
      "travel",
      "cid",
      "주한미군",
      "동두천",
      "보산역",
      "culture",
      "corporate-culture",
      "engineering-culture",
      "code-review",
    ],
  },
];
