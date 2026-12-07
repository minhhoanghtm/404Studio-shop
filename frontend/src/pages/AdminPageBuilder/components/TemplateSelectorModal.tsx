/**
 * Template Selector Modal
 * Allows administrator to start from pre-built layouts: Lookbook, About Us, Legal Policy, Campaign.
 */

import React from 'react';
import { Sparkles, BookOpen, Shirt, ShieldCheck, Zap } from 'lucide-react';
import { PAGE_TEMPLATES } from '@/shared/cms';
import { PageTemplate } from '@/shared/cms/types';
import { AtelierButton, AtelierModal } from '@/shared/components/AtelierPrimitives';

interface TemplateSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectTemplate: (template: PageTemplate) => void;
}

export const TemplateSelectorModal: React.FC<TemplateSelectorModalProps> = ({
  isOpen,
  onClose,
  onSelectTemplate,
}) => {
  const getTemplateIcon = (type: string) => {
    switch (type) {
      case 'lookbook':
        return <Shirt className="w-4 h-4 text-[var(--accent)]" />;
      case 'about':
        return <BookOpen className="w-4 h-4 text-[var(--accent)]" />;
      case 'policy':
        return <ShieldCheck className="w-4 h-4 text-[var(--accent)]" />;
      default:
        return <Zap className="w-4 h-4 text-[var(--accent)]" />;
    }
  };

  return (
    <AtelierModal
      id="cms-template-selector-modal"
      isOpen={isOpen}
      onClose={onClose}
      size="xl"
      mobileVariant="sheet"
      title="Thư Viện Mẫu Trang (Page Templates)"
      subtitle="Chọn một mẫu bố cục khởi tạo đạt chuẩn phong cách Atelier Vérité"
      headerIcon={
        <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-fresh)]/60 flex items-center justify-center text-[var(--text-heading)]">
          <Sparkles className="w-5 h-5" />
        </div>
      }
      footer={
        <div className="flex justify-end">
          <AtelierButton variant="outline" size="md" onClick={onClose}>
            Đóng
          </AtelierButton>
        </div>
      }
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {PAGE_TEMPLATES.map((tmpl) => (
          <div
            key={tmpl.id}
            className="flex flex-col justify-between p-5 rounded-xl border border-[var(--border)] bg-[var(--bg-alt)] hover:border-[var(--accent-fresh)] transition-colors group"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {getTemplateIcon(tmpl.type)}
                  <span className="font-mono text-xs uppercase tracking-wider text-[var(--accent)] font-semibold">
                    {tmpl.type}
                  </span>
                </div>
                <span className="text-xs text-[var(--text-muted)] font-mono">
                  {tmpl.sections.length} Phân vùng
                </span>
              </div>

              <h3 className="font-sans text-base text-[var(--text-heading)] font-semibold group-hover:text-[var(--accent)] transition-colors">
                {tmpl.name}
              </h3>

              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                {tmpl.description}
              </p>
            </div>

            <div className="pt-5">
              <AtelierButton
                variant="primary"
                size="md"
                onClick={() => onSelectTemplate(tmpl)}
                className="w-full"
              >
                Áp Dụng Mẫu Này
              </AtelierButton>
            </div>
          </div>
        ))}
      </div>
    </AtelierModal>
  );
};
