import { describe, expect, it } from "vitest";
import { clipboardText } from "@/scripts/clipboard-text";

describe("clipboardText", () => {
  it("copies code as it is written, without the line break at its end", () => {
    const code = "int main() {\n\n    return 0;\n}\n";

    expect(clipboardText(code, "cpp")).toBe("int main() {\n\n    return 0;\n}");
  });

  // A command that is pasted with its line break runs before the reader
  // has pressed Enter.
  it.each([
    ["one line break", "ls -al\n"],
    ["several line breaks", "ls -al\n\n\n"],
    ["a Windows line break", "ls -al\r\n"],
    ["no line break", "ls -al"],
  ])("leaves out %s at the end", (_case, code) => {
    expect(clipboardText(code, "bash")).toBe("ls -al");
  });

  // A note such as [!code ++] comes out of the line it marks, and the space
  // before it stays behind.
  it("leaves out the spaces and tabs at the end of a line", () => {
    const code = "const a = 1; \nconst b = 2;\t\t\n\nreturn a + b;  \n";

    expect(clipboardText(code, "ts")).toBe(
      "const a = 1;\nconst b = 2;\n\nreturn a + b;"
    );
    expect(clipboardText("$ ls -al \n", "bash")).toBe("ls -al");
  });

  it("copies a shell command without the prompt before it", () => {
    const code = "$ sudo apt update\n$ sudo apt install gcc\n";

    expect(clipboardText(code, "bash")).toBe(
      "sudo apt update\nsudo apt install gcc"
    );
  });

  it.each([
    "bash",
    "sh",
    "shell",
    "shellscript",
    "zsh",
    "console",
    "powershell",
  ])("knows %s as a language with prompts", language => {
    expect(clipboardText("$ whoami\n", language)).toBe("whoami");
  });

  it("copies the commands of a block and not what they print", () => {
    const code = [
      "$ free -m",
      "              total        used        free",
      "Mem:            486         275          36",
      "$ uptime",
      " 09:49:01 up 3 days",
      "",
    ].join("\n");

    expect(clipboardText(code, "bash")).toBe("free -m\nuptime");
  });

  it("leaves out the notes between the commands of a block", () => {
    const code = "# 1번 터미널 (Server)\n$ ./server 8080\n";

    expect(clipboardText(code, "shell")).toBe("./server 8080");
  });

  it("keeps the lines that a command runs on to", () => {
    const code = [
      "$ docker run \\",
      "    -p 80:80 \\",
      "    nginx",
      "Unable to find image 'nginx:latest' locally",
      "$ docker ps",
      "",
    ].join("\n");

    expect(clipboardText(code, "bash")).toBe(
      "docker run \\\n    -p 80:80 \\\n    nginx\ndocker ps"
    );
  });

  it("copies a shell script that shows no prompt whole", () => {
    const code = '#!/bin/bash\n\necho "$HOME"\nexit 0\n';

    expect(clipboardText(code, "bash")).toBe(
      '#!/bin/bash\n\necho "$HOME"\nexit 0'
    );
  });

  it("does not take a variable at the start of a line for a prompt", () => {
    const code = "$HOME/bin/tool --flag\n$EDITOR notes.txt\n";

    expect(clipboardText(code, "bash")).toBe(
      "$HOME/bin/tool --flag\n$EDITOR notes.txt"
    );
  });

  // What an editor shows for an empty line, not a prompt.
  it("does not take a dollar sign alone on a line for a prompt", () => {
    const code = "[user ~]$ ed\n1,2l\nHello world!$\n$\n";

    expect(clipboardText(code, "shell")).toBe(
      "[user ~]$ ed\n1,2l\nHello world!$\n$"
    );
  });

  it.each([["text"], ["php"], ["javascript"], [undefined]])(
    "keeps a dollar sign at the start of a line of %s",
    language => {
      const code = "$ Creating network app_in\n$ Creating service app_db\n";

      expect(clipboardText(code, language)).toBe(
        "$ Creating network app_in\n$ Creating service app_db"
      );
    }
  );
});
