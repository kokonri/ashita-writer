import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

function isHttpUrl(value) {
  return /^https?:\/\//i.test(String(value || ''));
}

export function MarkdownContent({ children }) {
  return (
    <div className="prose">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children: linkChildren }) => (
            <a
              href={href}
              onClick={(event) => {
                event.preventDefault();
                if (isHttpUrl(href)) window.mojian.system.openExternal(href).catch(() => {});
              }}
            >
              {linkChildren}
            </a>
          ),
        }}
      >
        {children || ''}
      </ReactMarkdown>
    </div>
  );
}
