// Strict JSON schemas returned by Gemini for the GLNZ Freemason Mentor engine.
// 1. GLOBAL_PROFILE_CATEGORIES & globalProfileUpdateSchema: Cross-thread Global User Profile (10 categories, max 10 bullets + 1 summary each).
// 2. mentorResponseSchema: Synchronous Mentor turn response (reply, 2 suggested next topics, optional thread title, award milestone signal).
// 3. awardProposalSchema: Generated Award / Distinction details when a milestone is earned.

import { Type } from '@google/genai';
import { AWARD_CATEGORIES } from './milestones.js';

export const GLOBAL_PROFILE_CATEGORIES = [
  {
    id: 'masonic_journey',
    category: 'Masonic Stage & Degree Progression',
    description: 'Self-shared stage in Freemasonry (e.g., prospective member, Entered Apprentice, Fellow Craft, Master Mason, Past Master) and approximate experience level.'
  },
  {
    id: 'lodge_context',
    category: 'Lodge Involvement & Offices',
    description: 'Non-confidential context about Lodge life, offices held or prepared for, committees, and visiting habits.'
  },
  {
    id: 'learning_style',
    category: 'Learning & Study Preferences',
    description: 'How the Brother absorbs material best (short summaries, structured study plans, Q&A drills, stories/analogies, primary-source reading).'
  },
  {
    id: 'ritual_interest',
    category: 'Ritual, Working & Memorisation',
    description: 'Interest in ritual preparation, floor work, delivery tips, memorisation techniques, and comparative Craft workings (never storing private ritual secrets).'
  },
  {
    id: 'symbolism_philosophy',
    category: 'Symbolism & Philosophical Inquiry',
    description: 'Appetite for allegorical interpretation, working tools symbolism, Enlightenment/moral philosophy, and reflective inquiry.'
  },
  {
    id: 'history_constitution',
    category: 'GLNZ History, Landmarks & Constitution',
    description: 'Curiosity about Grand Lodge of New Zealand history, Masonic landmarks, Book of Constitution themes, and wider Craft heritage.'
  },
  {
    id: 'leadership_service',
    category: 'Leadership, Mentoring & Service',
    description: 'Goals around mentoring newer Brethren, chair preparation, Lodge administration, harmony, and charitable/community service.'
  },
  {
    id: 'personal_reflection',
    category: 'Moral Reflection & Craft Application',
    description: 'How the Brother connects Masonic principles to everyday ethics, patience, self-improvement, and thoughtful reflection.'
  },
  {
    id: 'communication_style',
    category: 'Conversational Tone & Pacing',
    description: 'Observed preferences for tone, pacing, humour, formality, and whether they prefer direct answers or reflective/Socratic prompts.'
  },
  {
    id: 'study_goals',
    category: 'Active Study Goals & Curiosities',
    description: 'Recurring topics, upcoming talks/papers, questions to revisit, and long-term areas the Brother wants to explore.'
  }
];

export const globalProfileUpdateSchema = {
  type: Type.OBJECT,
  properties: {
    updates: {
      type: Type.ARRAY,
      description: 'Array of Global User Profile categories to update after this exchange. Only include categories where genuinely new, expanded, or revised observations emerged. Never store private ritual secrets, passwords, or third-party personal data. Return [] if nothing new was revealed.',
      items: {
        type: Type.OBJECT,
        properties: {
          id: {
            type: Type.STRING,
            enum: GLOBAL_PROFILE_CATEGORIES.map(c => c.id),
            description: 'ID of the preset Global User Profile category being updated.'
          },
          summary: {
            type: Type.STRING,
            description: 'A single concise summary bullet capturing what is currently known about the Brother in this category. This summary is fed into the Mentor context across all threads.'
          },
          bullets: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Complete up-to-date list of detailed observation bullets for this category (MAXIMUM 10 bullets). Synthesise and tighten when revising or approaching 10.'
          }
        },
        required: ['id', 'summary', 'bullets']
      }
    }
  },
  required: ['updates']
};

export const mentorResponseSchema = {
  type: Type.OBJECT,
  properties: {
    reply: {
      type: Type.STRING,
      description: 'The Mentor response formatted cleanly in Markdown (paragraphs, headings/lists/bold/italic as helpful). Do NOT list the 2 suggested next topics inside this field; place them exclusively in suggested_topics.'
    },
    suggested_topics: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'EXACTLY 2 concise, inviting suggested next topics or follow-up questions the Brother could ask next, tailored to the current exchange and their Global User Profile (roughly 5-14 words each).'
    },
    thread_title: {
      type: Type.STRING,
      description: 'If the current thread title is "New Conversation", supply a crisp 3-6 word title summarising the topic. Otherwise leave empty string "".'
    },
    award_milestone: {
      type: Type.OBJECT,
      description: 'Respect MILESTONE ELIGIBILITY in context. Most turns MUST be "none". Use "minor" when the Brother completes a thoughtful study exchange or deepens understanding on a topic. Use "major" ONLY when they reach a substantial milestone of consistent study or reflection.',
      properties: {
        tier: {
          type: Type.STRING,
          enum: ['none', 'minor', 'major'],
          description: '"minor" for a Study Milestone, "major" for a Major Distinction, otherwise "none".'
        },
        reason: {
          type: Type.STRING,
          description: 'One concise sentence describing what study, insight, or dedication earned this recognition. Leave empty if tier is "none".'
        }
      },
      required: ['tier']
    }
  },
  required: ['reply', 'suggested_topics', 'award_milestone']
};

export const awardProposalSchema = {
  type: Type.OBJECT,
  properties: {
    category: {
      type: Type.STRING,
      enum: AWARD_CATEGORIES.map(c => c.key),
      description: 'The award category that best matches the achievement.'
    },
    title: {
      type: Type.STRING,
      description: 'A dignified, memorable Masonic-themed award title (2-6 words, e.g. "Seeker of the Plumb Line", "Student of the Landmarks").'
    },
    description: {
      type: Type.STRING,
      description: 'A warm 1-2 sentence citation describing what the award commemorates.'
    },
    rationale: {
      type: Type.STRING,
      description: '1 sentence explaining specifically how this Brother’s recent study or reflection earned the recognition.'
    }
  },
  required: ['category', 'title', 'description', 'rationale']
};
