import {optionKeys, correct, checked, pick, keyLabel} from '../services/responses';
import {QuestionFigure} from './QuestionFigure';
import type { TutorSender } from '../services/tutorSession';
import type { TutorReply } from '../types';

import React, { useState, useRef } from 'react';
import { ExamQuestion } from '../types';
import { CheckCircle2, XCircle, BrainCircuit, Tag, BookOpen, Flag, Highlighter, RefreshCw, Strikethrough, Eraser } from 'lucide-react';
import { applyTextMark, emptyMarks, textSegments, type AnnotationTool, type TextMarks } from '../services/textAnnotations';
import QuestionTutorPanel from './QuestionTutorPanel';
import { CaseText } from './CaseText';
import {OriginalWording,SourceTags} from './OriginalWording';
import ReviewSources from './ReviewSources';
import { WrittenLesson } from './WrittenLesson';
import { parseLesson } from '../services/writtenLesson';
import { ReportQuestionButton } from './QuestionReports';
import { FlagNoteButton, FlagNoteLine } from './FlagNotes';

const cognitiveLabels: Record<string, string> = { '1.1': 'Recall', '1.2': 'Understanding', '1.3': 'Application' };

interface QuestionCardProps {
  question: ExamQuestion;
  index: number;
  selectedOption: string | null;
  isFlagged: boolean;
  onSelectOption: (option: string) => void;
  onToggleFlag: () => void;
  onDeepDive: (question: ExamQuestion) => Promise<TutorReply>;
  onChatSend: TutorSender;
  isSubmitted: boolean;
  feedbackMode?: boolean;
  privatePractice?: boolean;
  hideMetadata?: boolean;
  interactionDisabled?: boolean;
}

const QuestionCard: React.FC<QuestionCardProps> = ({
  question,
  index,
  selectedOption,
  isFlagged,
  onSelectOption,
  onToggleFlag,
  onDeepDive,
  onChatSend,
  isSubmitted,
  feedbackMode=false,
  privatePractice = false,
  hideMetadata = privatePractice,
  interactionDisabled = false
}) => {
  const [annotationTool, setAnnotationTool] = useState<AnnotationTool | null>(null);
  const [marks, setMarks] = useState<Record<string, TextMarks>>({});
  const [crossedOptions, setCrossedOptions] = useState<string[]>([]);
  const selectionGesture = useRef(false);

  // Content container ref — passed to QuestionTutorPanel so its selection
  // detection scope matches this card's content area.
  const cardContentRef = useRef<HTMLDivElement>(null);

  const getOptionStyle = (optionKey: string) => {
    if (!isSubmitted) {
      return checked(question,selectedOption,optionKey)
        ? 'bg-blue-50 border-blue-500 ring-1 ring-blue-500 print:border-slate-800 print:ring-0 print:bg-transparent'
        : 'bg-white hover:bg-slate-50 border-slate-200';
    }
    
    // Submitted Mode
    if (checked(question,question.correctAnswer,optionKey)) {
      return 'bg-green-50 border-green-500 ring-1 ring-green-500';
    }
    if (checked(question,selectedOption,optionKey) && selectedOption !== question.correctAnswer) {
      return 'bg-red-50 border-red-500';
    }
    return 'bg-white opacity-50 border-slate-200';
  };


  const annotateSelection = (tool: AnnotationTool) => {
    const selection = window.getSelection();
    const content = cardContentRef.current;
    if (interactionDisabled || isSubmitted || !content || !selection?.rangeCount || !selection.toString().trim()) return false;
    const range = selection.getRangeAt(0);
    if (!content.contains(range.commonAncestorContainer)) return false;
    const changes: { field: string; start: number; end: number }[] = [];
    content.querySelectorAll<HTMLElement>('[data-annotation-field]').forEach(element => {
      if (!range.intersectsNode(element)) return;
      const before = document.createRange();
      before.selectNodeContents(element);
      let start = 0, end = element.textContent?.length || 0;
      if (element.contains(range.startContainer)) {
        before.setEnd(range.startContainer, range.startOffset);
        start = before.toString().length;
      }
      if (element.contains(range.endContainer)) {
        before.setEnd(range.endContainer, range.endOffset);
        end = before.toString().length;
      }
      if (end > start) changes.push({ field: element.dataset.annotationField!, start, end });
    });
    if (!changes.length) return false;
    setMarks(previous => {
      const next = { ...previous };
      for (const { field, start, end } of changes) next[field] = applyTextMark(previous[field] || emptyMarks(), { start, end }, tool);
      return next;
    });
    selectionGesture.current = true;
    selection.removeAllRanges();
    return true;
  };

  const renderText = (field: string, text: string) => (
    <span data-annotation-field={field} className="select-text">
      {textSegments(text, marks[field] || emptyMarks()).map(segment => {
        const text = segment.strike ? <s>{segment.text}</s> : segment.text;
        return segment.highlight
          ? <mark key={segment.start} className="bg-yellow-200 text-slate-900 rounded-sm">{text}</mark>
          : <React.Fragment key={segment.start}>{text}</React.Fragment>;
      })}
    </span>
  );

  const finishSelection = () => {
    if (window.getSelection()?.toString().trim()) {
      selectionGesture.current = true;
      if (annotationTool) annotateSelection(annotationTool);
    }
  };

  return (
    <div className={`bg-white rounded-xl shadow-sm border overflow-hidden mb-6 print:shadow-none print:border-black print:mb-8 print:break-inside-avoid transition-all duration-300 ${isFlagged ? 'border-orange-300 ring-1 ring-orange-200' : 'border-slate-200'}`}>
      
      {/* Header Metadata */}
      <div className={`relative px-6 py-3 border-b flex flex-wrap gap-3 items-center text-xs text-slate-600 print:bg-transparent print:border-b print:border-gray-300 ${isFlagged ? 'bg-orange-50 border-orange-200' : 'bg-slate-50 border-slate-200'}`}>
        <span className="font-bold text-slate-900 text-sm">Q{index + 1}</span>
        <SourceTags question={question}/>
        {!hideMetadata && <>{Boolean(question.metadata.week) && <div className="flex items-center gap-1 print:hidden">
          <BookOpen className="w-3 h-3" /> Week {question.metadata.week}
        </div>}
        <div className="flex items-center gap-1 print:hidden">
          <Tag className="w-3 h-3" /> {question.metadata.cluster}
        </div></>}
        {(isSubmitted || !parseLesson(question.explanation)) && <>
        <span className="flex items-center gap-1 rounded-full bg-blue-50 px-2 py-1 text-blue-800 print:hidden"
          title="Cognitive demand recorded for this question; not a difficulty rating">
          <BrainCircuit className="w-3 h-3" /> {cognitiveLabels[question.metadata.cognitiveLevel] || 'Level'} · {question.metadata.cognitiveLevel}
        </span>
        <span className="bg-slate-200 px-2 py-0.5 rounded-full text-[10px] uppercase tracking-wider font-semibold print:hidden">
          {question.metadata.subtype.replace(/_/g, ' ')}
        </span>
        </>}
        {!hideMetadata && question.metadata.isMaintenance && (
          <span
            className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full text-[10px] uppercase tracking-wider font-semibold print:hidden"
            title="You aced this topic earlier — we're checking it's still solid."
          >
            <RefreshCw className="w-3 h-3" /> Maintenance
          </span>
        )}
        {hideMetadata && question.metadata.caseId && <span>{question.metadata.caseId.startsWith('related-')?'Linked questions':'Shared case'}</span>}
        
        {/* Report and Flag */}
        {(!isSubmitted || feedbackMode) && (
          <div className="ml-auto flex items-center gap-1 print:hidden">
            {!isSubmitted && <ReportQuestionButton question={question} where="exam" selectedOption={selectedOption} compact />}
            <button 
                onClick={onToggleFlag}
                disabled={interactionDisabled}
                className={`flex items-center gap-1 px-2 py-1 rounded transition-colors print:hidden ${isFlagged ? 'text-orange-600 bg-orange-100 font-bold' : 'text-slate-400 hover:text-orange-500 hover:bg-orange-50'}`}
                title="Flag for review"
            >
                <Flag className={`w-4 h-4 ${isFlagged ? 'fill-current' : ''}`} />
                {isFlagged ? 'Flagged' : 'Flag'}
            </button>
            {isFlagged && <FlagNoteButton question={question} />}
          </div>
        )}
      </div>

      <FlagNoteLine question={question} flagged={isFlagged} className="mx-6 mt-4 print:hidden" />
      <div className="p-6 relative" ref={cardContentRef}
        onPointerDown={() => { selectionGesture.current = false; }}
        onMouseUp={finishSelection}
        onKeyUp={event => { if (event.key === 'Shift') finishSelection(); }}>
        {!isSubmitted && (
            <div className="mb-4 print:hidden" onMouseUp={event => event.stopPropagation()}>
              <div role="group" aria-label={`Annotation tools for question ${index + 1}`} className="flex flex-wrap items-center gap-2">
                {([{ tool: 'highlight', label: 'Highlight', Icon: Highlighter }, { tool: 'strike', label: 'Strike out', Icon: Strikethrough }, { tool: 'erase', label: 'Erase', Icon: Eraser }] as const).map(({ tool, label, Icon }) => (
                  <button key={tool} type="button" disabled={interactionDisabled} aria-pressed={annotationTool === tool}
                    onMouseDown={event => event.preventDefault()}
                    onClick={() => { if (!annotateSelection(tool)) setAnnotationTool(current => current === tool ? null : tool); }}
                    className={`flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs transition-colors ${annotationTool === tool ? 'bg-yellow-100 border-yellow-500 text-slate-900' : 'border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-700'}`}
                    title={`Select text to ${label.toLowerCase()}, or turn this tool on first${tool === 'highlight' ? '. Select highlighted text and press Highlight again to remove it.' : ''}`}>
                    <Icon className="w-3.5 h-3.5" />{label}
                  </button>
                ))}
                {(crossedOptions.length > 0 || Object.values(marks).some(mark => mark.highlight.length || mark.strike.length)) && <button type="button" disabled={interactionDisabled}
                  onClick={() => { setMarks({}); setCrossedOptions([]); }} className="px-1.5 py-1 text-xs text-slate-500 underline hover:text-slate-700">Clear marks</button>}
              </div>
              <p className={annotationTool ? 'mt-2 text-xs text-slate-500' : 'sr-only'} role="status">{annotationTool ? `${annotationTool === 'highlight' ? 'Highlight' : annotationTool === 'strike' ? 'Strike out' : 'Erase'} is on. Select text to apply; press the tool again to turn it off.` : ''}</p>
            </div>
        )}

        <div className="text-slate-800 mb-4 text-base print:text-black">
          <CaseText text={question.vignette} mark={renderText}/>
        </div>

        {question.figureSha256 && <QuestionFigure hash={question.figureSha256}/>}
        {/* Lead In */}
        <p className="font-medium text-slate-900 mb-6 italic print:text-black">
          {renderText('leadIn', question.leadIn)}
        </p>

        {/* Options */}
        <div className="space-y-3">
          {question.responseType==='multiple' && <p className="text-sm font-medium text-slate-600">
            {isSubmitted ? 'Your selection · '+(selectedOption?[...selectedOption].join(', '):'None')+'   /   Key · '+keyLabel(question) : 'Select all that apply. Select again to clear a choice.'}
          </p>}
          {question.responseType==='text' && (isSubmitted ?
            <div className="space-y-2 text-sm break-words"><p>Your answer · {selectedOption || 'Unanswered'}</p>
            <p className="text-green-800">Accepted answers · {keyLabel(question)}</p>
            <p>Check equivalent wording against the explanation. Automatic marking uses a fixed answer list.</p></div> :
            <label className="block text-sm font-medium">Short answer
              <input className="block rounded-lg border border-slate-300 mt-2 p-3 text-base w-full" autoComplete="off"
                disabled={interactionDisabled} value={selectedOption || ''} maxLength={500}
                onChange={e=>onSelectOption(e.target.value)} placeholder={question.requiredEntries ? 'Enter '+question.requiredEntries+' answers, separated by commas' : 'Type your answer'}/>
            </label>)}
          {optionKeys(question).map((opt) => (
            <div key={opt} className="flex items-stretch gap-2">
            <button
              onClick={event => { if (!isSubmitted && (event.detail === 0 || (!selectionGesture.current && !window.getSelection()?.toString().trim()))) onSelectOption(pick(question,selectedOption,opt)); }}
              disabled={isSubmitted || interactionDisabled}
              aria-label={`Answer ${opt}: ${question.options[opt]}`}
              aria-pressed={checked(question,selectedOption,opt)}
              className={`flex-1 min-w-0 text-left p-4 rounded-lg border transition-all duration-200 flex items-start gap-3 print:border-gray-300 print:p-2 ${getOptionStyle(opt)}`}
            >
              <span className={`font-semibold min-w-[1.5rem] print:text-black ${isSubmitted && checked(question,question.correctAnswer,opt) ? 'text-green-700' : 'text-slate-500'}`}>
                {opt}
              </span>
              <span className={`text-slate-800 print:text-black ${!isSubmitted && crossedOptions.includes(opt) ? 'line-through opacity-60' : ''}`}>{renderText(`option-${opt}`, question.options[opt])}</span>
              {isSubmitted && checked(question,question.correctAnswer,opt) && (
                <CheckCircle2 className="w-5 h-5 text-green-600 ml-auto flex-shrink-0 print:hidden" />
              )}
              {isSubmitted && checked(question,selectedOption,opt) && !checked(question,question.correctAnswer,opt) && (
                <XCircle className="w-5 h-5 text-red-500 ml-auto flex-shrink-0 print:hidden" />
              )}
            </button>
            {!isSubmitted && <button type="button" disabled={interactionDisabled}
              aria-label={`${crossedOptions.includes(opt) ? 'Restore' : 'Cross out'} option ${opt}`} aria-pressed={crossedOptions.includes(opt)}
              title={`${crossedOptions.includes(opt) ? 'Restore' : 'Cross out'} option ${opt}`}
              onClick={() => setCrossedOptions(previous => previous.includes(opt) ? previous.filter(value => value !== opt) : [...previous, opt])}
              className={`self-center rounded-lg p-2 print:hidden transition-colors ${crossedOptions.includes(opt) ? 'bg-slate-200 text-slate-800' : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'}`}><Strikethrough className="w-4 h-4" /></button>}
            </div>
          ))}
        </div>

        {/* Status / Explanation (Hidden in Print Mode usually, separate key used instead) */}
        {isSubmitted && (
            <div className="mt-6 print:hidden">
                <div 
                    className={`flex items-center gap-2 mb-2 font-semibold ${correct(question,selectedOption) ? 'text-green-600' : selectedOption ? 'text-red-500' : 'text-amber-600'}`}
                >
                    {correct(question,selectedOption) ? 'Correct' : selectedOption ? 'Incorrect' : 'Unanswered: no answer chosen'}
                </div>
                
                <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 animate-fadeIn">
                    <h4 className="text-sm font-bold text-slate-900 mb-2">Explanation</h4>
                    <WrittenLesson question={question} answer={selectedOption} standalone={hideMetadata} />
                    <OriginalWording question={question}/>
                    {/* Sources, objectives and the tutor stay folded until asked for */}
                    <div className="mt-3 pt-3 border-t border-slate-200 flex flex-wrap items-start gap-x-3 gap-y-2">
                        <div className="flex-1 min-w-[12rem]"><ReviewSources question={question}/></div>
                        {!privatePractice && <QuestionTutorPanel
                            question={question}
                            onDeepDive={onDeepDive}
                            onChatSend={onChatSend}
                            contentRef={cardContentRef}
                        />}
                        <ReportQuestionButton question={question} where="results" selectedOption={selectedOption} />
                    </div>
                </div>
            </div>
        )}
      </div>
    </div>
  );
};

export default QuestionCard;
