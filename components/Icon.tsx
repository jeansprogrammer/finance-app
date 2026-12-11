import Image from 'next/image';

const SLUG = /^[a-z0-9-]+$/;

// name = nome do arquivo PNG (com transparência) em public/icons, sem extensão. Se não for um nome de arquivo, mostra o texto/emoji.
export default function Icon({
  name,
  size = 24,
  className = 'rounded-lg',
}: {
  name: string;
  size?: number;
  className?: string;
}) {
  if (!SLUG.test(name)) {
    return (
      <span aria-hidden style={{ fontSize: size * 0.8, lineHeight: 1 }}>
        {name}
      </span>
    );
  }
  return (
    <Image
      src={`/icons/${name}.png`}
      alt=""
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={`shrink-0 object-contain ${className}`}
    />
  );
}
