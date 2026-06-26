export interface SocialLink {
  platform: string;
  url: string;
  icon: string;
}

export const socials: SocialLink[] = [
  {
    platform: "GitHub",
    url: "https://github.com/usmankhan",
    icon: "github",
  },
  {
    platform: "LinkedIn",
    url: "https://linkedin.com/in/usmankhan",
    icon: "linkedin",
  },
  {
    platform: "Email",
    url: "mailto:usman@usmankhan.pro",
    icon: "email",
  },
];
