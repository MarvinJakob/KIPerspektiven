import { useParams } from 'react-router';
import { isNotFound, useArticle } from '../api/client';
import { ArticleFallbackNotice, ArticleView } from '../components/ArticleView';
import { LoadError, Loading } from '../components/Status';
import { useLang } from '../lib/lang';
import { useHead, usePageFocus } from '../lib/page';
import { NotFound } from './NotFound';

/** Redaktioneller Themenartikel unter /<sprache>/themenartikel/<id> (#67); unbekannte Artikel zeigen die Fehlerseite. */
export function ArticlePage() {
  const { id } = useParams();
  const { lang } = useLang();
  const article = useArticle(Number(id), lang);
  const heading = usePageFocus<HTMLHeadingElement>();
  useHead(article.data?.content.title, article.data?.content.subtitle ?? '');
  if (article.isPending) return <Loading />;
  if (isNotFound(article.error)) return <NotFound />;
  if (!article.data) return <LoadError onRetry={() => void article.refetch()} />;
  return <ArticleView article={article.data} titleRef={heading} notice={<ArticleFallbackNotice language={article.data.lang} />} />;
}
