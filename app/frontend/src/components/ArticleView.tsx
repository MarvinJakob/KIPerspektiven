import type { ReactNode, Ref } from 'react';
import type { components } from '../api/schema';
import { articleReadingText } from '../lib/articleText';
import { useLang, type Lang } from '../lib/lang';
import { ArticleBlocks } from './ArticleBlocks';
import { ArticleByline } from './ArticleByline';
import { ArticleHeader } from './ArticleHeader';
import { TranslationNotice } from './Status';
import '../pages/Article.css';

type Article = components['schemas']['PublishedArticle'];

/**
 * Hinweis für `notice`, wenn der Artikel nicht in der Sprache der Seite vorliegt (Sprach-Fallback). `language` ist
 * die Sprache des gezeigten Inhalts; stimmt sie mit der Seite überein, erscheint nichts.
 */
export function ArticleFallbackNotice({ language }: { language: Lang }) {
  const { lang, t } = useLang();
  if (language === lang) return null;
  return (
    <div className="article" lang={lang}>
      <TranslationNotice text={t('fallbackPost', { language: t(`langName.${language}`) })} />
    </div>
  );
}

/**
 * Veröffentlichter Themenartikel (#67, #136): gemeinsamer Artikelkopf mit Autor, Stand und Lesezeit (#56),
 * darunter der Inhalt im Layout des Artikels. `notice` erscheint zwischen Kopf und Inhalt, etwa beim Sprach-Fallback.
 */
export function ArticleView({ article, titleRef, notice }: { article: Article; titleRef: Ref<HTMLHeadingElement>; notice?: ReactNode }) {
  const { content, lang, authorName, authorAvatar, updated } = article;
  return (
    <article lang={lang}>
      <ArticleHeader
        title={content.title}
        titleRef={titleRef}
        subtitle={content.subtitle}
        byline={<ArticleByline author={authorName} portrait={authorAvatar?.src} updated={updated} text={articleReadingText(content)} />}
      />
      {notice}
      <ArticleBlocks blocks={content.blocks} layout={content.layout} />
    </article>
  );
}
