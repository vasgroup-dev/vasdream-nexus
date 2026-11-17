import { useLanguage } from '@/contexts/LanguageContext';

const FormSendError = () => {
  const { t } = useLanguage();
  return (
    <p role="alert" className="text-sm text-destructive text-center">
      {t('form.sendError')}{' '}
      <a href="mailto:b2b@vasdream.com" className="underline">b2b@vasdream.com</a>.
    </p>
  );
};

export default FormSendError;
