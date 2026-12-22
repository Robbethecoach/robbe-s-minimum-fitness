import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Link } from 'react-router-dom';
import privacy from '@/content/legal/privacy.md?raw';
import terms from '@/content/legal/terms.md?raw';
import { LEGAL_VERSION, hasPlaceholders } from '@/lib/legal';

const TEXTS = { privacy, terms } as const;

const Legal = ({ doc }: { doc: keyof typeof TEXTS }) => {
  const text = TEXTS[doc];
  return (
    <main className="mx-auto max-w-2xl px-6 pb-20 pt-24">
      <p className="text-[12px] tracking-[0.12em] uppercase text-muted-foreground">
        Generalist Fitness · version {LEGAL_VERSION}
        {hasPlaceholders(text) && ' · draft'}
      </p>
      <article
        className="mt-2 space-y-4 text-[15px] leading-relaxed
          [&_h1]:font-serif [&_h1]:italic [&_h1]:text-4xl [&_h1]:mb-6
          [&_h2]:font-serif [&_h2]:italic [&_h2]:text-2xl [&_h2]:pt-6
          [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1.5
          [&_a]:underline [&_a]:underline-offset-2
          [&_table]:w-full [&_table]:text-[13px] [&_table]:block [&_table]:overflow-x-auto
          [&_th]:text-left [&_th]:font-medium [&_th]:border-b [&_th]:border-border [&_th]:py-2 [&_th]:pr-3
          [&_td]:align-top [&_td]:border-b [&_td]:border-border [&_td]:py-2 [&_td]:pr-3"
      >
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{text}</ReactMarkdown>
      </article>
      <p className="mt-12 text-[13px] text-muted-foreground">
        <Link to={doc === 'privacy' ? '/terms' : '/privacy'} className="underline underline-offset-2">
          {doc === 'privacy' ? 'Terms of use' : 'Privacy policy'}
        </Link>
      </p>
    </main>
  );
};

export default Legal;
