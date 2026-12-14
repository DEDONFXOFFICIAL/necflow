const email = 'nectraderxyz@gmail.com';

export function SupportEmail({ label = email }: { label?: string }) {
  return <a href={`mailto:${email}`}>{label}</a>;
}
