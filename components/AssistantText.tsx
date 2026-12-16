import React from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

// Model text is untrusted. Support study notes and tables, never embedded content,
// raw HTML, remote images, or links with script/data/custom protocol targets.
export default function AssistantText({text}:{text:string}){
  return <div className="tutor-answer">
    <Markdown remarkPlugins={[[remarkGfm,{singleTilde:false}]]} skipHtml
      allowedElements={['h1','h2','h3','h4','h5','h6','p','ul','ol','li','a','strong','em','del','hr','blockquote',
        'code','pre','br','table','thead','tbody','tr','th','td']}
      components={{
        a:({href,children})=>href && /^https?:\/\//i.test(href)
          ? <a href={href} rel="noopener noreferrer" target="_blank">{children}</a> : <>{children}</>,
        table:({children})=><div className="tutor-table" role="region" aria-label="Comparison" tabIndex={0}><table>{children}</table></div>,
      }}>{text}</Markdown>
  </div>;
}
