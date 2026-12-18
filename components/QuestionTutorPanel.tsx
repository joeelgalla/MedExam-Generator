import { rememberVisibleTutor, tutorKey, tutorSession, type TutorSender } from '../services/tutorSession';
import type { TutorReply } from '../types';
import { ReviewAccess, ReviewSetup } from './ReviewAccess';
import { OpenPdf, PdfAccess, PdfStatus, MatchedPdf } from './PdfAccess';
import { pageForFile, pagesForItem } from '../services/pdfReferences';
import React, { useState, useRef, useEffect } from 'react';
import { ExamQuestion, ChatMessage } from '../types';
import { BookOpen, Search, Loader2, MessageSquare, Send, Sparkles, X } from 'lucide-react';

const AnswerMarkdown=React.lazy(()=>import('./AssistantText'));
// A stale asset URL after a deployment must not take down the review.
class AnswerBoundary extends React.Component<{text:string;children:React.ReactNode}> {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){
    return this.state.failed
      ? <p className="whitespace-pre-wrap break-words text-sm">{this.props.text}</p>
      : this.props.children;
  }
}
const AssistantText=React.memo(function AssistantText({text}:{text:string}){
  return <AnswerBoundary text={text}>
    <React.Suspense fallback={<span className="text-sm text-slate-500">Formatting answer…</span>}>
      <AnswerMarkdown text={text}/>
    </React.Suspense>
  </AnswerBoundary>;
});

function Waiting({started,stop}:{started:number;stop:()=>void}) {
  const elapsed=()=>Math.max(0,Math.floor((Date.now()-started)/1000));
  const [seconds,setSeconds]=useState(elapsed);
  useEffect(()=>{
    const id=setInterval(()=>setSeconds(elapsed()),1000);
    return ()=>clearInterval(id);
  },[started]);
  return <div className="py-3 text-sm text-slate-600">
    <div className="flex items-center gap-2">
      <Loader2 size={15} className="animate-spin shrink-0"/>
      <span>Waiting for tutor</span>
      <span className="tabular-nums" aria-hidden="true">{seconds}s</span>
      <button type="button" className="ml-auto text-indigo-700 font-medium" onClick={stop}>Stop waiting</button>
    </div>
    {seconds>=8 && <p className="mt-1 text-xs">You can keep reviewing or type your next question.</p>}
  </div>;
}

function ModelLabel({reply}:{reply:TutorReply}){
  const id=reply.modelVersion || reply.model;
  if(!id)return null;
  const label=id.replace(/^gemini-4-(neon|hydrogen)(?:-\d+)?$/i,(_,variant)=>
    'Gemini 4 '+variant[0].toUpperCase()+variant.slice(1));
  return <span className="text-xs font-normal text-slate-500 break-all" title={
    (reply.model?'Requested '+reply.model:'')+(reply.modelVersion?' · Returned '+reply.modelVersion:'')
  }>{label}</span>;
}

interface Props {
  question: ExamQuestion;
  onDeepDive: (question: ExamQuestion) => Promise<TutorReply>;
  onChatSend: TutorSender;
  attemptId?: string;
  // Container ref where text selections should trigger the "Ask about this"
  // popup. Must wrap the question content (vignette, lead-in, options,
  // explanation) AND this panel. Selections inside this panel's own chat
  // thread are automatically excluded so users can copy from replies freely.
  contentRef: React.RefObject<HTMLElement | null>;
}

const QuestionTutorPanel: React.FC<Props> = ({ question, onDeepDive, onChatSend, contentRef, attemptId }) => {
  const access = React.useContext(ReviewAccess);
  const [showFiles,setShowFiles] = useState(false);
  const [setup,setSetup] = useState<'chat'|'sources'|null>(null);
  const files = React.useMemo(()=>access?.files(question),[access,question]);
  const reader=React.useContext(PdfAccess);
  const cited=reader && pagesForItem(reader.index,question.metadata.itemId);
  function fileOrder(id:string) {
    if(!reader || !cited?.length)return 0;
    const page=pageForFile(reader.index,id);
    const n=cited.findIndex(p=>p.doc===page?.doc&&p.page===page?.page);
    return n<0 ? cited.length : n;
  }
  const count = files?.length;
  const allowed = access?.enabled ?? true;
  // Deep Dive state
  const [isDeepDiving, setIsDeepDiving] = useState(false);
  const [analysis, setAnalysis] = useState<TutorReply | null>(null);
  const deepDiveContent=analysis?.text;
  const [deepDiveError, setDeepDiveError] = useState<string | null>(null);

  const key=tutorKey(access?.tutorScope,question,attemptId);
  const thread=React.useMemo(()=>tutorSession(key),[key]);
  const {open:chatOpen,messages:chatMessages,draft:chatInput,pending,failed,error:chatError,unsaved} =
    React.useSyncExternalStore(thread.subscribe,thread.snapshot,thread.snapshot);
  useEffect(()=>{if(allowed) thread.resume();},[allowed,thread]);
  const focusChatOnOpen=useRef(false);
  const isSending=!!pending;
  const chatInputRef = useRef<HTMLTextAreaElement>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const chatPanelRef = useRef<HTMLDivElement>(null);

  useEffect(()=>{
    if(!allowed || !chatOpen || !key)return;
    const remember=()=>{
      const rect=chatPanelRef.current?.getBoundingClientRect();
      if(rect && rect.height && rect.bottom>0 && rect.top<window.innerHeight)rememberVisibleTutor(key);
    };
    window.addEventListener('pagehide',remember);
    return ()=>window.removeEventListener('pagehide',remember);
  },[key,allowed,chatOpen]);

  // Floating "Ask about this" popup. Uses viewport-fixed positioning so it
  // works regardless of container overflow/scroll.
  const [selectionPopup, setSelectionPopup] = useState<{ text: string; top: number; left: number } | null>(null);

  useEffect(() => {
    if (chatOpen && focusChatOnOpen.current) {
      focusChatOnOpen.current = false;
      chatInputRef.current?.focus();
    }
  }, [chatOpen]);

  // Start a long answer at its first line, so the student can read down.
  useEffect(() => {
    const scroller=chatScrollRef.current;
    if(!scroller)return;
    const latest=scroller.lastElementChild as HTMLElement|null;
    if(latest)scroller.scrollTop=latest.offsetTop;
  }, [chatMessages, isSending, chatOpen]);

  // Attach selection detection to the parent-provided content container.
  useEffect(() => {
    const container = contentRef.current;
    if (!container) return;

    const handleMouseUp = () => {
      const selection = window.getSelection();
      if (!selection || selection.rangeCount === 0) {
        setSelectionPopup(null);
        return;
      }
      const text = selection.toString().trim();
      if (!text) {
        setSelectionPopup(null);
        return;
      }
      const range = selection.getRangeAt(0);
      if (!container.contains(range.commonAncestorContainer) ||
          Array.from(container.querySelectorAll('[data-private-source]')).some(node=>range.intersectsNode(node))) {
        setSelectionPopup(null);
        return;
      }
      // Exclude selections inside the chat thread — users should be able to
      // copy from replies without triggering the popup.
      if (chatPanelRef.current && chatPanelRef.current.contains(range.commonAncestorContainer)) {
        setSelectionPopup(null);
        return;
      }
      const rect = range.getBoundingClientRect();
      setSelectionPopup({
        text,
        top: rect.top - 36, // viewport coords — position: fixed
        left: rect.left + rect.width / 2,
      });
    };

    container.addEventListener('mouseup', handleMouseUp);
    return () => container.removeEventListener('mouseup', handleMouseUp);
  }, [contentRef]);

  useEffect(()=>{
    if (allowed && setup==='chat') {
      setSetup(null);
      focusChatOnOpen.current=true;
      thread.toggle(true);
    }
  },[allowed,setup,thread]);

  const handleDeepDiveClick = async () => {
    if (!allowed || count===0) { setSetup('sources'); return; }
    setSetup(null);
    if (isDeepDiving) return;
    setDeepDiveError(null);
    setIsDeepDiving(true);
    try {
      const result = await onDeepDive(question);
      setAnalysis(result);
    } catch (error) {
      setDeepDiveError(error instanceof Error ? error.message : 'Source analysis did not complete. Try again.');
    } finally {
      setIsDeepDiving(false);
    }
  };

  const handleSendChat = (overrideText?:string) => {
    const text=(overrideText ?? chatInput).trim();
    if (!allowed || !text || isSending) return;
    const history: ChatMessage[] = [
      ...(deepDiveContent ? [{role:'assistant' as const,text:deepDiveContent}] : []),
      ...chatMessages.map(({role,text})=>({role,text})),
    ];
    thread.send(text,request=>onChatSend(question,history,text,request));
  };

  const handleChatKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!isSending && e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void handleSendChat();
    }
  };

  const handleAskAboutSelection = () => {
    if (!selectionPopup) return;
    const selText = selectionPopup.text;
    setSelectionPopup(null);
    window.getSelection()?.removeAllRanges();
    thread.edit(`What is the significance of "${selText}" in this question?`);
    if (chatOpen) setTimeout(() => chatInputRef.current?.focus(), 0);
    else { focusChatOnOpen.current = true; thread.toggle(true); }
  };

  return (
    <>
      <div className="basis-full flex flex-wrap gap-2 print:hidden">
        <OpenPdf question={question}/>
        {!deepDiveContent && !isDeepDiving && !deepDiveError && <button type="button"
          onClick={handleDeepDiveClick}
          className="flex items-center gap-2 px-3 py-2 bg-white text-slate-700 text-sm font-medium rounded-lg hover:bg-slate-100 border border-slate-300"
        >
          <Search size={16}/> Find supporting passages
        </button>}
        <button type="button"
          onClick={()=>{
            if(!allowed){setSetup('chat');return;}
            setSetup(null);focusChatOnOpen.current=!chatOpen;thread.toggle(!chatOpen);
          }}
          aria-expanded={chatOpen}
          className="flex items-center gap-2 px-3 py-2 bg-indigo-50 text-indigo-800 text-sm font-medium rounded-lg hover:bg-indigo-100 border border-indigo-200"
        >
          <MessageSquare size={16}/> {chatOpen?'Hide tutor':'Ask the AI Tutor'}{chatMessages.length?' ('+chatMessages.length/2+')':''}
        </button>
      </div>
      <PdfStatus/>

      {access && setup && (!allowed || setup==='sources') &&
        <ReviewSetup access={access} sources={setup==='sources'} count={count || 0} close={()=>setSetup(null)}/>}
      {files && !!count && <details onToggle={e=>setShowFiles(e.currentTarget.open)} className="basis-full w-full text-xs leading-relaxed text-slate-700 print:hidden">
        <summary className="cursor-pointer text-slate-600">{cited?.length?'Text excerpts':'Read matching material'} ({count})</summary>
        <div className="mt-2 max-h-80 overflow-y-auto space-y-2">
          {showFiles && files.slice().sort((a,b)=>fileOrder(a.id)-fileOrder(b.id)).map(file=><details key={file.id} className="bg-white rounded p-2 border">
            <summary className="cursor-pointer font-medium break-words">{file.name}</summary>
            <OpenPdf question={question} fileId={file.id}/>
            <p className="mt-2 whitespace-pre-wrap break-words">{file.content}</p>
          </details>)}
        </div>
      </details>}
      {deepDiveError && (
        <div role="alert" className="w-full basis-full mt-2 p-4 bg-amber-50 rounded-lg border border-amber-200">
          <p className="text-sm text-amber-950">{deepDiveError}</p>
          <button onClick={handleDeepDiveClick} disabled={isDeepDiving} className="mt-2 text-sm font-semibold text-blue-700 underline disabled:opacity-50">Retry source analysis</button>
        </div>
      )}

      {isDeepDiving && (
        <div className="w-full basis-full mt-2 p-4 bg-blue-50 rounded-lg border border-blue-100 flex items-center justify-center gap-3 animate-pulse">
          <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />
          <span className="text-xs text-blue-800 font-medium">Scanning source files for evidence...</span>
        </div>
      )}

      {deepDiveContent && (
        <div className="w-full basis-full mt-2 p-4 bg-blue-50/50 rounded-lg border border-blue-200 animate-slideUp">
          <div className="flex items-center gap-2 mb-3">
            <BookOpen size={16} className="text-blue-700"/><h5 className="font-semibold text-slate-900">Source analysis</h5>
            <ModelLabel reply={analysis}/>
            <button type="button" className="ml-auto p-1" aria-label="Close source analysis" onClick={()=>setAnalysis(null)}><X size={17}/></button>
          </div>
          {analysis.finding && analysis.finding!=='not_found' && analysis.analysis && analysis.evidence?.length ? <>
            <h6 className="text-sm font-semibold mb-2">{{supported:'Supporting passage found',partial:'Partial support found',conflicting:'Possible disagreement with the answer key'}[analysis.finding]}</h6>
            <MatchedPdf question={question} evidence={analysis.evidence}/>
            {analysis.evidence.map((e,i)=><figure key={i} className="mb-3 rounded-lg bg-white px-4 py-3 border border-slate-200">
              <figcaption className="text-xs font-medium text-slate-600 mb-1">{e.fileName}</figcaption>
              <blockquote className="text-[15px] whitespace-pre-line leading-relaxed break-words text-slate-900">{e.quote}</blockquote>
            </figure>)}
            <h6 className="text-xs font-semibold text-blue-800 mb-1">AI interpretation</h6>
            <AssistantText text={analysis.analysis}/>
          </> : <AssistantText text={deepDiveContent} />}
        </div>
      )}

      {allowed && chatOpen && <section ref={chatPanelRef} aria-label="AI tutor" data-tutor-question={question.id}
        className="basis-full w-full min-w-0 mt-2 rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden print:hidden">
        <div className="flex items-center gap-2 px-3 py-3 border-b border-slate-100">
          <MessageSquare size={17} className="text-indigo-700"/>
          <h5 className="font-semibold text-slate-900 text-sm">AI Tutor</h5>
          <span className="text-xs text-slate-500">{count ? count+(count===1?' file':' files') : 'General knowledge'}</span>
          <div className="ml-auto flex items-center gap-2">
          {(chatMessages.length>0 || chatInput || pending) && <button type="button" className="text-xs text-slate-600 underline"
            onClick={()=>{if(window.confirm('Clear this tutor conversation and draft from this tab?'))thread.clear();}}>Clear chat</button>}
          <button type="button" onClick={()=>thread.toggle(false)} aria-label="Close the AI tutor" title="Close (keeps the conversation)"
            className="ml-auto p-1 rounded text-slate-500 hover:bg-slate-100"><X size={17}/></button>
          </div>
        </div>
        {unsaved && <p role="alert" className="m-3 text-sm text-amber-900">Tab storage is unavailable. Copy your question before refreshing.</p>}
        {!chatMessages.length && !pending && <p className="px-4 pt-3 text-sm text-slate-600">
          {count===0?'No study files match. The tutor can explain the case using general knowledge.':'Ask about this case or select text in the question to ask about a phrase.'}
        </p>}
        {(chatMessages.length>0 || pending) &&
          <div ref={chatScrollRef} role="log" aria-label="Conversation" className="relative max-h-[60dvh] overflow-y-auto px-3 sm:px-5">
            {chatMessages.map((m,i)=>m.role==='user' ?
              <div key={i} className="flex justify-end pt-4">
                <p className="max-w-[90%] whitespace-pre-wrap break-words rounded-2xl rounded-br-sm bg-indigo-50 text-indigo-950 px-4 py-2.5 text-sm">{m.text}</p>
              </div> :
              <div key={i} className="py-4 min-w-0">
                <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-indigo-800">
                  <Sparkles size={14}/> Tutor <ModelLabel reply={m}/>
                </div>
                <AssistantText text={m.text}/>
              </div>
            )}
            {pending && <div className="pt-3">
              <p className="ml-auto w-fit max-w-[90%] whitespace-pre-wrap break-words rounded-2xl bg-indigo-50 text-indigo-950 px-4 py-2.5 text-sm">{pending.text}</p>
              <Waiting started={pending.started} stop={()=>thread.stop()}/>
            </div>}
          </div>}
        {chatError && <div className="m-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-950" role="alert">
          {failed && failed!==chatInput && <p className="mb-1 break-words whitespace-pre-wrap">{failed}</p>}
          {chatError} <button type="button" className="underline font-medium" onClick={()=>handleSendChat(failed)}>Retry</button>
        </div>}
        <div className="m-3 flex items-end gap-2 rounded-xl border border-slate-300 p-2 focus-within:ring-2 focus-within:ring-indigo-500">
          <textarea aria-label="Question for the AI tutor" ref={chatInputRef} value={chatInput}
            onChange={e=>thread.edit(e.target.value)} onKeyDown={handleChatKeyDown}
            placeholder={isSending?"Draft your next question…":"Ask a question about this case…"} rows={2}
            className="min-w-0 flex-1 p-1.5 text-base sm:text-sm bg-white text-slate-900 outline-none resize-y"
            />
          <button type="button" onClick={()=>void handleSendChat()} aria-label="Send tutor message"
            disabled={isSending || !chatInput.trim()}
            className="p-2.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:bg-slate-300">
            <Send size={17}/>
          </button>
        </div>
        {!unsaved && key && <p className="mx-3 mb-3 text-xs text-slate-500">Saved in this tab · Cleared on sign-out</p>}
      </section>}


      {/* Floating "Ask about this" button (viewport-fixed) */}
      {allowed && selectionPopup && (
        <button
          onMouseDown={(e) => { e.preventDefault(); handleAskAboutSelection(); }}
          style={{
            position: 'fixed',
            top: selectionPopup.top,
            left: selectionPopup.left,
            transform: 'translateX(-50%)',
            zIndex: 50,
          }}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 text-white text-xs font-semibold rounded-full shadow-lg hover:bg-slate-700 print:hidden"
        >
          <Sparkles className="w-3 h-3" /> Ask about this
        </button>
      )}
    </>
  );
};

export default QuestionTutorPanel;
