// Onboarding (flow K, no Figma frame; built from the Create meal form pattern). Four optional steps:
// goal, nutrients and order, targets, calorie visibility. Each has Skip, and "Skip for now" finishes
// at once (approved 19 Dec). Everything can be changed later in Profile.
import { useState } from 'react';
import { Navigate } from 'react-router';
import { ActionBar, Card, ScreenHeader, Switch } from '../../components/index.ts';
import type { Target } from '../../nutrition/index.ts';
import type { NutrientKey } from '../../nutrition/foodRecord.ts';
import { updateGoals, updateSettings, type Goal } from '../../storage/index.ts';
import { useAppData } from '../../app/AppData.tsx';
import { TaskScreen } from '../../app/Layout.tsx';
import { useToasts } from '../../app/Toasts.tsx';
import shared from '../screens.module.css';
import { draftOf, GoalChooser, GOAL_NUTRIENTS, NutrientChooser, SkipButton, TargetEditor, targetOf, type TargetDraft } from '../Profile/GoalParts.tsx';

const STEPS = ['Your goal', 'Your nutrients', 'Targets', 'Calories'] as const;

export function Onboarding() {
  const { db, goals, settings, writeContext } = useAppData();
  const toasts = useToasts();
  const [step, setStep] = useState(0);
  const [goal, setGoal] = useState<Goal | null>(goals.goal);
  const [nutrients, setNutrients] = useState<NutrientKey[]>(goals.nutrients);
  const [drafts, setDrafts] = useState<Partial<Record<NutrientKey, TargetDraft>>>({});
  const [showErrors, setShowErrors] = useState(false);
  const [calories, setCalories] = useState(settings.calorieVisibility);
  const [busy, setBusy] = useState(false);

  const finish = async (save: { goal: Goal | null; nutrients: NutrientKey[]; targets: Partial<Record<NutrientKey, Target>>; calorieVisibility: boolean }) => {
    setBusy(true);
    try {
      await updateGoals(db, writeContext(), goals.rev, { goal: save.goal, nutrients: save.nutrients, targets: save.targets });
      await updateSettings(db, writeContext(), settings.rev, { calorieVisibility: save.calorieVisibility, onboardingComplete: true });
    } catch (e) {
      toasts.showError(e);
      setBusy(false);
    }
  };

  const targets = (): Partial<Record<NutrientKey, Target>> | null => {
    const out: Partial<Record<NutrientKey, Target>> = {};
    for (const k of nutrients) {
      const r = targetOf(drafts[k] ?? draftOf(undefined));
      if ('error' in r) return null;
      if (r.target.type !== 'none') out[k] = r.target;
    }
    return out;
  };

  const next = () => {
    if (step === 2 && !targets()) return setShowErrors(true);
    if (step < STEPS.length - 1) return setStep(step + 1);
    void finish({ goal, nutrients, targets: targets() ?? {}, calorieVisibility: calories });
  };
  const skip = () => {
    if (step === 1) setNutrients([]);
    if (step === 2) setDrafts({});
    if (step === 3) return void finish({ goal, nutrients, targets: targets() ?? {}, calorieVisibility: settings.calorieVisibility });
    setStep(step + 1);
  };
  const skipAll = () => void finish({ goal: null, nutrients: [], targets: {}, calorieVisibility: settings.calorieVisibility });

  if (settings.onboardingComplete) return <Navigate to="/" replace />;
  const title = STEPS[step];
  return (
    <TaskScreen
      title={title}
      header={
        <ScreenHeader
          title={`Step ${step + 1} of ${STEPS.length}`}
          leading={step === 0 ? { kind: 'close', label: 'Skip for now', onClick: skipAll } : { kind: 'back', onClick: () => setStep(step - 1) }}
          headingLevel={2}
        />
      }
      footer={<ActionBar action={{ label: step === STEPS.length - 1 ? 'Finish' : 'Continue', onClick: next, busy }} />}
    >
      <div className={shared.stackTight}>
        <h1 className={shared.sectionHeading}>{title}</h1>
        <p className={shared.cardMeta}>
          {step === 0 && 'What would you like help with? Your goal only suggests nutrients to follow. Everything is optional and stays on this device.'}
          {step === 1 && 'Choose the nutrients you want to follow, in your order. You can change them at any time, and every nutrient is still recorded.'}
          {step === 2 && 'Add a target only if you have one in mind. The app never sets one for you.'}
          {step === 3 && 'Choose whether calories are shown. When they are hidden, calorie data is still stored.'}
        </p>
      </div>
      {step === 0 && (
        <Card padding="list" gap={0}>
          <GoalChooser
            value={goal}
            onChange={(g) => {
              setGoal(g);
              setNutrients(GOAL_NUTRIENTS[g]);
            }}
          />
        </Card>
      )}
      {step === 1 && (
        <Card padding="panel" gap={8}>
          <NutrientChooser value={nutrients} onChange={setNutrients} showCalories={calories} />
        </Card>
      )}
      {step === 2 &&
        (nutrients.length === 0 ? (
          <p className={shared.cardMeta}>No nutrients chosen, so there is nothing to set here.</p>
        ) : (
          nutrients.map((k) => (
            <Card key={k} padding="panel" gap={8}>
              <TargetEditor nutrient={k} draft={drafts[k] ?? draftOf(undefined)} onChange={(d) => setDrafts({ ...drafts, [k]: d })} showError={showErrors} />
            </Card>
          ))
        ))}
      {step === 3 && (
        <Card padding="panel" gap={8}>
          <Switch label="Show calories" hint="Off hides calories in every view, including totals, charts and messages." checked={calories} onChange={setCalories} />
        </Card>
      )}
      <div>
        <SkipButton onClick={step === 0 ? skipAll : skip} label={step === 0 ? 'Skip for now' : 'Skip'} />
      </div>
    </TaskScreen>
  );
}
