import type { Props } from "astro";
import IconMail from "@/assets/icons/IconMail.svg";
import IconGitHub from "@/assets/icons/IconGitHub.svg";
import IconBrandX from "@/assets/icons/IconBrandX.svg";
import IconLinkedin from "@/assets/icons/IconLinkedin.svg";
import IconTelegram from "@/assets/icons/IconTelegram.svg";
import { SITE } from "@/config";

interface Social {
  name: string;
  href: string;
  linkTitle: string;
  icon: (_props: Props) => Element;
}

export const SOCIALS: Social[] = [
  {
    name: "GitHub",
    href: "https://github.com/devkoriel",
    linkTitle: `${SITE.title} on GitHub`,
    icon: IconGitHub,
  },
  {
    name: "X",
    href: "https://x.com/devkoriel",
    linkTitle: `${SITE.title} on X`,
    icon: IconBrandX,
  },
  {
    name: "LinkedIn",
    href: "https://www.linkedin.com/in/devkoriel/",
    linkTitle: `${SITE.title} on LinkedIn`,
    icon: IconLinkedin,
  },
  {
    name: "Telegram",
    href: "https://t.me/whoskoriel",
    linkTitle: `Telegram Channel`,
    icon: IconTelegram,
  },
  {
    name: "Mail",
    href: "mailto:dev.koriel@gmail.com",
    linkTitle: `Send an email to ${SITE.title}`,
    icon: IconMail,
  },
] as const;

/** A place to share a post. */
interface ShareTarget {
  /** The name on the link. */
  name: string;
  /** The link, up to where the encoded address of the post goes. */
  href: string;
}

export const SHARE_LINKS: ShareTarget[] = [
  { name: "X", href: "https://x.com/intent/post?url=" },
  { name: "Telegram", href: "https://t.me/share/url?url=" },
  { name: "Facebook", href: "https://www.facebook.com/sharer.php?u=" },
  {
    name: "LinkedIn",
    href: "https://www.linkedin.com/sharing/share-offsite/?url=",
  },
  { name: "WhatsApp", href: "https://wa.me/?text=" },
  { name: "Email", href: "mailto:?subject=See%20this%20post&body=" },
];
