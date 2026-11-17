import { motion, useInView } from 'framer-motion';
import { useRef, useState } from 'react';
import { Database, Lock, TrendingUp, Building2, ArrowRight, Sparkles, X, CheckCircle2, Globe, Users, Percent } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { FORMS_URL } from '@/config';
import PartnerModal from './PartnerModal';
import FormSendError from './FormSendError';

const BedbankSection = () => {
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true, margin: '-100px' });
  const [showHotelForm, setShowHotelForm] = useState(false);
  const [isPartnerModalOpen, setIsPartnerModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    hotelName: '',
    contactName: '',
    email: '',
    phone: '',
    location: '',
    rooms: '',
    hp: '',
  });
  const { t } = useLanguage();

  const features = [
    { icon: Database, title: t('bedbank.feature1.title'), description: t('bedbank.feature1.desc') },
    { icon: Lock, title: t('bedbank.feature2.title'), description: t('bedbank.feature2.desc') },
    { icon: TrendingUp, title: t('bedbank.feature3.title'), description: t('bedbank.feature3.desc') },
    { icon: Building2, title: t('bedbank.feature4.title'), description: t('bedbank.feature4.desc') },
  ];

  const hotelBenefits = [
    { icon: Globe, text: t('bedbank.hotelBenefit1') },
    { icon: Users, text: t('bedbank.hotelBenefit2') },
    { icon: Percent, text: t('bedbank.hotelBenefit3') },
    { icon: CheckCircle2, text: t('bedbank.hotelBenefit4') },
  ];

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isHotelSubmitted, setIsHotelSubmitted] = useState(false);
  const [sendError, setSendError] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendError(false);
    setIsSubmitting(true);
    try {
      if (!FORMS_URL) throw new Error('FORMS_URL is not configured in src/config.ts');
      const res = await fetch(FORMS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ formType: 'hotel', data: formData }),
      });
      const result = await res.json().catch(() => null);
      if (!res.ok || result?.success !== true) {
        throw new Error(result?.error || `Request failed [${res.status}]`);
      }
      setIsSubmitting(false);
      setIsHotelSubmitted(true);
    } catch (err) {
      console.error('Email send error:', err);
      setIsSubmitting(false);
      setSendError(true);
    }
  };

  return (
    <section id="bedbank" className="relative py-32 overflow-hidden">
      {/* Background */}
      <div className="absolute inset-0 bg-gradient-to-b from-background via-primary/5 to-background" />
      <div className="absolute inset-0 grid-pattern opacity-50" />

      {/* Floating orbs */}
      <motion.div
        animate={{ y: [-20, 20, -20], x: [-10, 10, -10] }}
        transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute top-20 right-10 w-64 h-64 bg-accent/10 rounded-full blur-3xl"
      />
      <motion.div
        animate={{ y: [20, -20, 20] }}
        transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute bottom-20 left-10 w-48 h-48 bg-neon-purple/15 rounded-full blur-3xl"
      />

      <div ref={ref} className="relative container mx-auto px-4 lg:px-8">
        <div className="grid lg:grid-cols-2 gap-16 items-center">
          {/* Left: Content */}
          <motion.div
            initial={{ opacity: 0, x: -50 }}
            animate={isInView ? { opacity: 1, x: 0 } : {}}
            transition={{ duration: 0.8 }}
          >
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full glass border border-neon-purple/30 mb-6">
              <Sparkles size={14} className="text-neon-purple" />
              <span className="text-xs font-mono text-neon-purple">{t('bedbank.badge')}</span>
              <span className="text-xs text-muted-foreground">{t('bedbank.badgeText')}</span>
            </div>

            <h2 className="text-4xl lg:text-5xl font-bold mb-6">
              <span className="text-foreground">{t('bedbank.title')}</span>
            </h2>

            <p className="text-xl text-muted-foreground mb-4 leading-relaxed">
              {t('bedbank.subtitle')}
              <span className="text-accent font-semibold"> {t('bedbank.subtitleHighlight')}</span>.
            </p>

            <p className="text-muted-foreground mb-8 leading-relaxed">
              {t('bedbank.description')}
            </p>

            <div className="flex flex-col sm:flex-row items-start gap-4 mb-8">
              <button 
                onClick={() => setIsPartnerModalOpen(true)}
                className="btn-glow group px-6 py-3 rounded-xl bg-gradient-to-r from-accent to-neon-purple text-accent-foreground font-semibold flex items-center gap-2 glow-cyan"
              >
                {t('bedbank.getStarted')}
                <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
              </button>
              <span className="text-sm text-muted-foreground flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-accent" />
                {t('bedbank.availableVia')}
              </span>
            </div>

            {/* Hotel CTA - Enhanced with Purple theme */}
            <div className="glass rounded-xl p-6 border border-neon-purple/30">
              <h3 className="text-lg font-semibold text-foreground mb-3 flex items-center gap-2">
                <Building2 size={20} className="text-neon-purple" />
                {t('bedbank.hotelTitle')}
              </h3>
              <p className="text-sm text-muted-foreground mb-4">
                {t('bedbank.hotelDesc')}
              </p>
              <ul className="space-y-2 mb-4">
                {hotelBenefits.map((benefit) => (
                  <li key={benefit.text} className="flex items-center gap-2 text-sm text-muted-foreground">
                    <benefit.icon size={14} className="text-neon-purple flex-shrink-0" />
                    <span>{benefit.text}</span>
                  </li>
                ))}
              </ul>
              <button
                onClick={() => setShowHotelForm(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-neon-purple/10 border border-neon-purple/30 text-neon-purple text-sm font-medium hover:bg-neon-purple/20 transition-colors"
              >
                {t('bedbank.startHere')} <ArrowRight size={14} />
              </button>
            </div>
          </motion.div>

          {/* Right: Feature Cards */}
          <motion.div
            initial={{ opacity: 0, x: 50 }}
            animate={isInView ? { opacity: 1, x: 0 } : {}}
            transition={{ duration: 0.8, delay: 0.2 }}
            className="grid grid-cols-1 sm:grid-cols-2 gap-4"
          >
            {features.map((feature, index) => (
              <motion.div
                key={feature.title}
                initial={{ opacity: 0, y: 20 }}
                animate={isInView ? { opacity: 1, y: 0 } : {}}
                transition={{ duration: 0.5, delay: 0.3 + index * 0.1 }}
                className="spotlight-card spotlight-border glass rounded-xl p-6 group cursor-pointer"
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const x = ((e.clientX - rect.left) / rect.width) * 100;
                  const y = ((e.clientY - rect.top) / rect.height) * 100;
                  e.currentTarget.style.setProperty('--mouse-x', `${x}%`);
                  e.currentTarget.style.setProperty('--mouse-y', `${y}%`);
                }}
              >
                <feature.icon
                  size={28}
                  className="text-accent mb-4 group-hover:scale-110 transition-transform duration-300"
                />
                <h3 className="font-semibold text-foreground mb-2">{feature.title}</h3>
                <p className="text-sm text-muted-foreground">{feature.description}</p>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </div>

      {/* Hotel Form Modal */}
      {showHotelForm && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm"
          onClick={() => { setShowHotelForm(false); setIsHotelSubmitted(false); setSendError(false); }}
        >
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="w-full max-w-md glass-strong rounded-2xl p-6 border border-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            {isHotelSubmitted ? (
              <div className="text-center py-8">
                <div className="w-16 h-16 rounded-full bg-accent/10 flex items-center justify-center mx-auto mb-4">
                  <CheckCircle2 size={32} className="text-accent" />
                </div>
                <h3 className="text-xl font-bold text-foreground mb-2">
                  {t('partner.thankYouTitle')}
                </h3>
                <p className="text-sm text-muted-foreground mb-6">
                  {t('partner.thankYouDesc')}
                </p>
                <button
                  onClick={() => { setShowHotelForm(false); setIsHotelSubmitted(false); setSendError(false); setFormData({ hotelName: '', contactName: '', email: '', phone: '', location: '', rooms: '', hp: '' }); }}
                  className="px-6 py-2 rounded-lg glass border border-white/10 text-sm font-medium text-foreground hover:bg-white/10 transition-colors"
                >
                  {t('partner.close')}
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-xl font-bold text-foreground">{t('bedbank.formTitle')}</h3>
                  <button
                    onClick={() => setShowHotelForm(false)}
                    className="p-2 rounded-lg hover:bg-white/10 transition-colors"
                  >
                    <X size={20} className="text-muted-foreground" />
                  </button>
                </div>

                <p className="text-sm text-muted-foreground mb-6">
                  {t('bedbank.formDesc')}
                </p>

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1">{t('bedbank.formHotelName')} *</label>
                    <input
                      type="text"
                      required
                      value={formData.hotelName}
                      onChange={(e) => setFormData({ ...formData, hotelName: e.target.value })}
                      className="w-full px-4 py-2 rounded-lg bg-muted border border-white/10 text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent/50"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1">{t('bedbank.formContactName')} *</label>
                    <input
                      type="text"
                      required
                      value={formData.contactName}
                      onChange={(e) => setFormData({ ...formData, contactName: e.target.value })}
                      className="w-full px-4 py-2 rounded-lg bg-muted border border-white/10 text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent/50"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-foreground mb-1">{t('bedbank.formEmail')} *</label>
                      <input
                        type="email"
                        required
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        className="w-full px-4 py-2 rounded-lg bg-muted border border-white/10 text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent/50"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-foreground mb-1">{t('bedbank.formPhone')}</label>
                      <input
                        type="tel"
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        className="w-full px-4 py-2 rounded-lg bg-muted border border-white/10 text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent/50"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-foreground mb-1">{t('bedbank.formLocation')} *</label>
                      <input
                        type="text"
                        required
                        value={formData.location}
                        onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                        className="w-full px-4 py-2 rounded-lg bg-muted border border-white/10 text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent/50"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-foreground mb-1">{t('bedbank.formRooms')}</label>
                      <input
                        type="number"
                        value={formData.rooms}
                        onChange={(e) => setFormData({ ...formData, rooms: e.target.value })}
                        className="w-full px-4 py-2 rounded-lg bg-muted border border-white/10 text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent/50"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full btn-glow py-3 rounded-xl bg-gradient-to-r from-accent to-neon-purple text-accent-foreground font-semibold disabled:opacity-50"
                  >
                    {isSubmitting ? t('partner.submitting') : t('bedbank.formSubmit')}
                  </button>
                  {sendError && <FormSendError />}
                  <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', width: 1, height: 1, overflow: 'hidden' }}>
                    <input
                      type="text"
                      name="hp"
                      tabIndex={-1}
                      autoComplete="off"
                      value={formData.hp}
                      onChange={(e) => setFormData({ ...formData, hp: e.target.value })}
                    />
                  </div>
                </form>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
      
      <PartnerModal isOpen={isPartnerModalOpen} onClose={() => setIsPartnerModalOpen(false)} />
    </section>
  );
};

export default BedbankSection;
