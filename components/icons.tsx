import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

function Icon({ children, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export function PlayIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M8 5.14v13.72c0 .8.87 1.3 1.56.9l11.2-6.86a1.05 1.05 0 000-1.8L9.56 4.24A1.05 1.05 0 008 5.14z" />
    </svg>
  );
}

export function PauseIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M7 4.5h3.5v15H7zM13.5 4.5H17v15h-3.5z" />
    </svg>
  );
}

export function SkipBackIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M6 5h2v14H6zM19 5.6v12.8c0 .8-.9 1.3-1.6.85L8.8 13.1a1 1 0 010-1.7l8.6-5.6c.7-.45 1.6.04 1.6.85z" />
    </svg>
  );
}

export function SkipForwardIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M16 5h2v14h-2zM5 5.6v12.8c0 .8.9 1.3 1.6.85l8.6-5.6a1 1 0 000-1.7L6.6 4.75C5.9 4.3 5 4.79 5 5.6z" />
    </svg>
  );
}

export function SearchIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M20 20l-3.9-3.9" />
    </Icon>
  );
}

export function DownloadIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 3.5v11" />
      <path d="M7.5 10.5L12 15l4.5-4.5" />
      <path d="M4.5 19.5h15" />
    </Icon>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4.5 12.5l5 5 10-11" />
    </Icon>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M6 6l12 12M18 6L6 18" />
    </Icon>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 5v14M5 12h14" />
    </Icon>
  );
}

export function TrashIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 7h16M9.5 7V4.5h5V7M6 7l1 12.5h10L18 7" />
    </Icon>
  );
}

export function UploadIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 20.5v-11" />
      <path d="M7.5 13.5L12 9l4.5 4.5" />
      <path d="M4.5 4.5h15" />
    </Icon>
  );
}

export function CartIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M2.5 3.5h2.2a1 1 0 01.98.8l.42 2.2" />
      <path d="M6.1 6.5h14.4l-1.8 7.2a1.6 1.6 0 01-1.55 1.2H8.6a1.6 1.6 0 01-1.57-1.3z" />
      <circle cx="9.5" cy="19.5" r="1.6" />
      <circle cx="17" cy="19.5" r="1.6" />
    </Icon>
  );
}

export function LoopIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M7 5.5h9.5a4 4 0 014 4v1a4 4 0 01-1 2.6" />
      <path d="M9.5 3l-2.5 2.5 2.5 2.5" />
      <path d="M17 18.5H7.5a4 4 0 01-4-4v-1a4 4 0 011-2.6" />
      <path d="M14.5 21l2.5-2.5-2.5-2.5" />
    </Icon>
  );
}

export function ShuffleIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3.5 6h3.2c1.1 0 2.1.55 2.7 1.46l5.2 8.08a3.2 3.2 0 002.7 1.46h2.2" />
      <path d="M3.5 18h3.2c1.1 0 2.1-.55 2.7-1.46l1.3-2.02" />
      <path d="M13.6 8.02l1.2-1.56A3.2 3.2 0 0117.5 5h2.7" />
      <path d="M17.8 2.8L20.5 5l-2.7 2.2" />
      <path d="M17.8 14.8l2.7 2.2-2.7 2.2" />
    </Icon>
  );
}

export function NoteIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5.5 3.5h9.6L19.5 8v12.5H5.5z" />
      <path d="M14.8 3.6V8h4.5" />
      <path d="M8.5 12h7M8.5 15.5h7M8.5 19h4" />
    </Icon>
  );
}

const STAR_PATH =
  "M12 3.6l2.6 5.28 5.83.85-4.22 4.11 1 5.81L12 16.9l-5.21 2.75 1-5.81L3.57 9.73l5.83-.85z";

export function StarIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d={STAR_PATH} />
    </Icon>
  );
}

/** The starred state; an outline that only changes colour reads as a hover. */
export function StarFilledIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d={STAR_PATH} />
    </svg>
  );
}

export function MusicIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="7" cy="18" r="2.5" />
      <circle cx="18" cy="15.5" r="2.5" />
      <path d="M9.5 18V7l11-2.5v11" />
    </Icon>
  );
}

export function VolumeIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4.5 9.5h3l4.5-3.5v12l-4.5-3.5h-3z" />
      <path d="M16 9.5a4 4 0 010 5" />
    </Icon>
  );
}

export function VolumeMuteIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4.5 9.5h3l4.5-3.5v12l-4.5-3.5h-3z" />
      <path d="M16 10l4 4M20 10l-4 4" />
    </Icon>
  );
}

export function ArrowRightIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 12h13M13 6.5L18.5 12 13 17.5" />
    </Icon>
  );
}

export function ChevronDownIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M6 9.5l6 6 6-6" />
    </Icon>
  );
}

export function ChevronLeftIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M14.5 6l-6 6 6 6" />
    </Icon>
  );
}

export function ChevronRightIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M9.5 6l6 6-6 6" />
    </Icon>
  );
}

export function SlidersIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 7h14M5 12h14M5 17h14" />
      <circle cx="9" cy="7" r="2" fill="currentColor" stroke="none" />
      <circle cx="15" cy="12" r="2" fill="currentColor" stroke="none" />
      <circle cx="8" cy="17" r="2" fill="currentColor" stroke="none" />
    </Icon>
  );
}

export function LockIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="5" y="10.5" width="14" height="9.5" rx="2" />
      <path d="M8.5 10.5V8a3.5 3.5 0 017 0v2.5" />
    </Icon>
  );
}

export function MailIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2" />
      <path d="M4 7l8 6 8-6" />
    </Icon>
  );
}

export function InstagramIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="3.5" y="3.5" width="17" height="17" rx="4.5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17" cy="7" r="1.1" fill="currentColor" stroke="none" />
    </Icon>
  );
}

export function TikTokIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M16.6 2.5h-3v12.2a2.6 2.6 0 11-2.1-2.55V9.05a5.6 5.6 0 105.1 5.57V8.9a6.3 6.3 0 003.9 1.33V7.2a3.5 3.5 0 01-3.9-3.4v-1.3z" />
    </svg>
  );
}

export function SoundCloudIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M1.4 13.1v3.3c0 .2.13.32.28.32.15 0 .27-.13.27-.32V13.1c0-.2-.12-.33-.27-.33-.15 0-.28.14-.28.33zm1.8-1.5v4.83c0 .2.13.33.28.33.16 0 .28-.13.28-.33V11.6c0-.2-.12-.34-.28-.34-.15 0-.28.14-.28.34zm1.83-.72v5.55c0 .2.13.34.29.34.16 0 .28-.14.28-.34v-5.55c0-.2-.12-.34-.28-.34-.16 0-.29.14-.29.34zm1.84-.45v6c0 .21.13.35.3.35.16 0 .29-.14.29-.35v-6c0-.22-.13-.36-.3-.36-.16 0-.29.14-.29.36zM8.73 8.9v7.55c0 .23.14.38.32.38.18 0 .32-.15.32-.38V8.9c0-.24-.14-.4-.32-.4-.18 0-.32.16-.32.4zm1.9-1.3v8.84c0 .24.15.4.34.4.2 0 .35-.16.35-.4V7.6c0-.25-.15-.42-.35-.42-.19 0-.34.17-.34.42zm1.94-.62v9.45c0 .25.16.43.36.43.21 0 .37-.18.37-.43V6.98c0-.26-.16-.44-.37-.44-.2 0-.36.18-.36.44zm2.05 9.9c0 .27.17.46.4.46h5.66A2.87 2.87 0 0024 14.42a2.87 2.87 0 00-4.02-2.63A5.53 5.53 0 0014.6 6.5c-.5 0-.98.09-1.42.24-.2.07-.26.15-.26.34v9.8z" />
    </svg>
  );
}

export function YouTubeIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M21.6 7.6a2.6 2.6 0 00-1.83-1.84C18.14 5.3 12 5.3 12 5.3s-6.14 0-7.77.46A2.6 2.6 0 002.4 7.6C2 9.24 2 12 2 12s0 2.76.4 4.4a2.6 2.6 0 001.83 1.84c1.63.46 7.77.46 7.77.46s6.14 0 7.77-.46a2.6 2.6 0 001.83-1.84C22 14.76 22 12 22 12s0-2.76-.4-4.4zM10 15.2V8.8l5.5 3.2-5.5 3.2z" />
    </svg>
  );
}

/*
 * The two below are official brand paths, which are drawn edge to edge of a
 * 0 0 24 24 box. The hand-drawn logos above leave about 2 units of margin, so
 * these are given an inset viewBox to match — without it they read as noticeably
 * larger than the icons beside them in the same row.
 */

export function XIcon(props: IconProps) {
  return (
    <svg viewBox="-2 -2 28 28" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z" />
    </svg>
  );
}

export function LinktreeIcon(props: IconProps) {
  return (
    <svg viewBox="-2 -2 28 28" fill="currentColor" aria-hidden="true" {...props}>
      <path d="m13.73635 5.85251 4.00467-4.11665 2.3248 2.3808-4.20064 4.00466h5.9085v3.30473h-5.9365l4.22865 4.10766-2.3248 2.3338L12.0005 12.099l-5.74052 5.76852-2.3248-2.3248 4.22864-4.10766h-5.9375V8.12132h5.9085L3.93417 4.11666l2.3248-2.3808 4.00468 4.11665V0h3.4727zm-3.4727 10.30614h3.4727V24h-3.4727z" />
    </svg>
  );
}
