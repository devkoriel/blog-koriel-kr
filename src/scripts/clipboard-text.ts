/** The languages whose code blocks show commands behind a prompt. */
const PROMPT_LANGUAGES = new Set([
  "bash",
  "sh",
  "shell",
  "shellscript",
  "zsh",
  "console",
  "powershell",
]);

/** What a post writes before a command to type. */
const PROMPT = "$ ";

/** A command that goes on in the next line ends with this. */
const CONTINUES = "\\";

/**
 * The commands of a shell block: the lines behind a prompt and the lines they
 * run on to, without the prompts, what the commands printed and the notes
 * between them. Empty for a block that shows no prompt.
 */
function commandsOf(lines: readonly string[]): string[] {
  return lines.reduce<string[]>((commands, line) => {
    if (line.startsWith(PROMPT)) {
      const command = line.slice(PROMPT.length);
      return command.trim() === "" ? commands : [...commands, command];
    }
    const before = commands.at(-1);
    return before?.endsWith(CONTINUES) ? [...commands, line] : commands;
  }, []);
}

/**
 * What the copy button of a code block puts on the clipboard. The line break
 * at the end is left out, because a terminal runs a pasted command as soon as
 * it meets one, and so are the spaces at the ends of lines, which a note such
 * as `[!code ++]` leaves behind when it is taken out of its line. From a shell
 * block that shows prompts, only the commands are taken, so they can be
 * pasted as they are.
 */
export function clipboardText(code: string, language?: string): string {
  const written = code.replace(/[ \t]+$/gm, "").replace(/[\r\n]+$/, "");
  if (language === undefined || !PROMPT_LANGUAGES.has(language)) {
    return written;
  }

  const commands = commandsOf(written.split(/\r?\n/));
  return commands.length > 0 ? commands.join("\n") : written;
}
