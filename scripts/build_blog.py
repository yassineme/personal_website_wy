#!/usr/bin/env python3
"""Build the static blog from editable metadata and article fragments. No dependencies."""
from pathlib import Path
from datetime import date, datetime, timezone
from email.utils import format_datetime
from html import escape, unescape
from urllib.parse import quote
import json, math, re, xml.etree.ElementTree as ET
ROOT = Path(__file__).resolve().parents[1]
SITE = 'https://www.wyassine.com/'
AUTHOR = 'Yassine W. Medjati'
E = escape
ARROW = '<svg class="ui-arrow-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="1em" height="1em" style="display:inline-block;vertical-align:-.125em;flex:none" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M7 17 17 7M7 7h10v10"/></svg>'
POSTS = json.loads((ROOT/'content/posts.json').read_text())
for p in POSTS:
    p['body_html'] = (ROOT/'content/posts'/p['body']).read_text()
    p['words'] = len(re.sub(r'<[^>]+>', ' ', p['body_html']).split())
    p['minutes'] = max(1, math.ceil(p['words']/200))
    p['date_label'] = date.fromisoformat(p['date_modified']).strftime('%d %b %Y').lstrip('0')
    p['prefix'] = '../' if '/' in p['url'] else ''
PERSON = {'@type':'Person','@id':SITE+'#person','name':AUTHOR,'url':SITE+'about','sameAs':['https://www.linkedin.com/in/yassine-medjati/']}

def article_schema(p):
    return {'@type':'BlogPosting','@id':SITE+p['url']+'#article','headline':p['title'],'description':p['description'],'url':SITE+p['url'],'mainEntityOfPage':SITE+p['url'],'datePublished':p['date_published'],'dateModified':p['date_modified'],'author':{'@id':SITE+'#person'},'publisher':{'@id':SITE+'#person'},'isPartOf':{'@id':SITE+'blog#blog'},'articleSection':p['category'],'inLanguage':'en','wordCount':p['words'],'image':SITE+'assets/blog-social.png'}

def head(title,description,url,prefix='',graph=None,article=False):
    schema={'@context':'https://schema.org','@graph':graph or []}
    schema_json=json.dumps(schema,ensure_ascii=False).replace('</','<\\/')
    return f'''<!doctype html>
<html lang="en" data-typography="instrument-newsreader">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{E(title)}</title>
  <meta name="description" content="{E(description)}">
  <meta name="author" content="{AUTHOR}">
  <meta name="theme-color" content="#0b0c0c">
  <link rel="canonical" href="{SITE}{url}">
  <link rel="icon" href="{prefix}favicon.ico" sizes="any">
  <link rel="icon" href="{prefix}assets/brand/icon-32.png" type="image/png" sizes="32x32">
  <link rel="apple-touch-icon" href="{prefix}assets/brand/icon-180.png">
  <link rel="manifest" href="{prefix}site.webmanifest">
  <link rel="alternate" type="application/rss+xml" title="Notes on change — Yassine W. Medjati" href="{prefix}blog/feed.xml">
  <meta property="og:site_name" content="{AUTHOR}">
  <meta property="og:type" content="{'article' if article else 'website'}">
  <meta property="og:title" content="{E(title)}">
  <meta property="og:description" content="{E(description)}">
  <meta property="og:url" content="{SITE}{url}">
  <meta property="og:image" content="{SITE}assets/blog-social.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="Notes on change — AI, transformation and leadership by Yassine W. Medjati">
  <meta name="twitter:card" content="summary_large_image">
  <script type="application/ld+json">{schema_json}</script>
  <link rel="preload" href="{prefix}assets/fonts/instrument-sans-normal.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="{prefix}profile.css">
  <link rel="stylesheet" href="{prefix}journal.css">
  <script src="{prefix}journal.js" defer></script>
  <link rel="stylesheet" href="{prefix}site-ui.css">
  <link rel="stylesheet" href="{prefix}typography-fonts.css">
  <link rel="stylesheet" href="{prefix}typography-proposals.css">
  <script src="{prefix}site-ui.js" defer></script>
  <link rel="stylesheet" href="{prefix}ai-signals.css">
  <script src="{prefix}data/ai-signals-snapshot.js" defer></script>
  <script src="{prefix}signals-core.js" defer></script>
  <script src="{prefix}signals-reader.js?v=20261029-icons-2" defer></script>
  <script src="{prefix}ai-signals.js?v=20261029-icons-2" defer></script>
  <link rel="stylesheet" href="{prefix}privacy.css">
  <script src="{prefix}site-config.js" defer></script>
  <script src="{prefix}privacy-core.js" defer></script>
  <script src="{prefix}privacy.js?v=20261029-icons-2" defer></script>
  <script src="{prefix}booking.js?v=20261029-icons-2" defer></script>
<meta name="referrer" content="strict-origin">
</head>
<body class="journal-page{' journal-article' if article else ''}">
<a class="skip-link" href="#main-content">Skip to content</a>
<div class="journal-shell">
'''

def header(prefix='',blog_current=False):
    return f'''<header class="journal-header">
  <a class="brand-link" href="/" aria-label="{AUTHOR} — home"><img class="brand-symbol" src="{prefix}assets/brand/logo-ivory.png" width="36" height="36" alt=""></a>
  <nav class="journal-nav" aria-label="Main navigation">
    <a href="/">Home</a>
    <a href="{prefix}blog"{' aria-current="page"' if blog_current else ''}>Blog</a>
    <a class="nav-experience" href="/about">Experience</a>
    <a class="nav-contact" href="https://cal.com/yassine-m-zowgc4/15min" data-cal-popup target="_blank" rel="noopener noreferrer">Let’s talk ↗</a>
  </nav>
</header>'''

def footer(prefix=''):
    return f'''<footer class="journal-footer"><span>© 2026 {AUTHOR}</span><div class="journal-footer-links"><a href="/about">About &amp; experience</a><a href="{prefix}blog/feed.xml">RSS ↗</a><a href="https://www.linkedin.com/in/yassine-medjati/" target="_blank" rel="noopener noreferrer">LinkedIn ↗</a></div></footer>
</div></body></html>'''

def invitation(title,text,subject,eyebrow='From reading to doing'):
    return f'''<section class="journal-invitation" aria-label="Work together"><div><span class="mono">{E(eyebrow)}</span><h2>{title}</h2></div><div class="invitation-copy"><p>{E(text)}</p><a class="solid-link" href="/contact">Start a conversation <span aria-hidden="true">↗</span></a><div style="margin-top:18px"><a class="text-link" href="https://cal.com/yassine-m-zowgc4/15min" data-cal-popup target="_blank" rel="noopener noreferrer">Book a 15-minute call <span class="link-arrow" aria-hidden="true">↗</span></a></div></div></section>'''

def new_label(p):
    return f'<span class="journal-new" data-published="{E(p["date_published"])}" hidden>New</span>'

def row(p):
    stamp='Updated ' if p['date_published']!=p['date_modified'] else ''
    return f'''<a class="journal-row" data-category="{E(p['category'])}" data-search="{E(p['seo_title']+' '+p['description'])}" href="{p['url']}"><span class="row-number" aria-hidden="true">{p['number']}</span><span class="row-category mono">{E(p['category'])} {new_label(p)}</span><div class="row-story"><h3>{E(p['title'])}</h3><p>{E(p['excerpt'])}</p></div><span class="row-meta mono">{stamp}<time datetime="{p['date_modified']}">{p['date_label']}</time><br><span class="meta-time">{p['minutes']} min read</span></span><span class="row-arrow" aria-hidden="true">↗</span></a>'''

featured=next(p for p in POSTS if p.get('featured'))
blogschema={'@type':'Blog','@id':SITE+'blog#blog','name':'Notes on change','description':'Practical perspectives on AI strategy, digital transformation and leadership.','url':SITE+'blog','author':{'@id':SITE+'#person'},'blogPost':[article_schema(p) for p in POSTS]}
breadcrumb={'@type':'BreadcrumbList','itemListElement':[{'@type':'ListItem','position':1,'name':'Home','item':SITE},{'@type':'ListItem','position':2,'name':'Blog','item':SITE+'blog'}]}
index=head('AI Strategy & Digital Transformation Blog | Yassine W. Medjati','Practical notes on AI roadmaps, digital transformation and leadership. Decision guides for teams turning ambition into everyday business value.','blog',graph=[PERSON,blogschema,breadcrumb])+header(blog_current=True)
index=index.replace('<body class="journal-page">','<body class="journal-page journal-index">').replace('</head>','<link rel="stylesheet" href="/blog-index.css"><script src="/blog-index.js" defer></script><script src="/blog-new-labels.js" defer></script>\n</head>')
index+='''<main id="main-content">
<section class="journal-intro" aria-labelledby="journal-title">
  <div class="journal-edition mono"><span>Independent perspectives / YWM</span><span>AI · Transformation · People</span></div>
  <div class="journal-hero">
    <div class="journal-heading"><p class="journal-eyebrow mono"><span aria-hidden="true">↳</span> Notes on change</p><h1 id="journal-title">Notes on<br><em>change.</em></h1><p class="journal-deck">AI is moving fast.<br>How we think, lead and work needs a closer look.</p><a class="journal-explore mono" href="#reading-room">Explore the notes <span aria-hidden="true">↓</span></a></div>
    <div class="journal-field"><div class="field-coordinate mono" aria-hidden="true">Fig. 01 / A shifting perspective</div><canvas id="journal-orbit" aria-hidden="true"></canvas><div class="field-axis" aria-hidden="true"><span class="mono">Technology</span><span class="mono">People</span><span class="mono">Change</span></div><button class="field-motion mono" type="button" aria-pressed="false" hidden>Pause motion</button></div>
  </div>
  <div class="journal-baseline mono"><span>By Yassine W. Medjati</span><span>Essays / Frameworks / Questions</span><a href="blog/feed.xml">RSS ↗</a></div>
</section>
'''
index+=f'''<a class="featured-story" href="{featured['url']}"><span class="featured-index" aria-hidden="true">{featured['number']}</span><div class="featured-copy"><span class="story-kicker mono">In focus / {E(featured['category'])} {new_label(featured)}</span><h2>{E(featured['title'])}</h2><p>{E(featured['excerpt'])}</p></div><div class="featured-bottom"><span class="mono">{featured['minutes']} min read</span><span class="featured-read">Read the note <span aria-hidden="true">↗</span></span></div></a>'''
index+='''<section class="reading-room" id="reading-room" aria-labelledby="reading-heading"><div class="reading-heading"><h2 id="reading-heading">The index<span aria-hidden="true"> /</span></h2><span class="mono">Open a line of thought.</span></div>
<div class="journal-controls" hidden><div class="topic-filters" role="group" aria-label="Filter notes by topic">'''
for category in ['All','Strategy','Leadership','Operating models']:
    index+=f'<button class="topic-button" type="button" data-topic="{category}" aria-pressed="{str(category=="All").lower()}">{category}</button>'
index+='''</div><label class="journal-search"><span>Search</span><input id="journal-search" type="search" placeholder="Find a note…" autocomplete="off"></label></div>
<div class="journal-list">'''+''.join(row(p) for p in POSTS)+'''</div><div class="empty-state" hidden><p>No notes match that search.</p><button class="clear-filters" type="button">Show all notes</button></div>
<div class="reading-end"><span class="mono" id="reading-count" role="status" aria-live="polite">'''+str(len(POSTS))+''' notes to explore</span><a href="blog/feed.xml">Follow via RSS ↗</a></div></section>'''
index+='''<section class="journal-outro" aria-label="Work together"><span class="mono">Continue the conversation</span><a href="/contact">What are you thinking about? <span aria-hidden="true">↗</span></a></section></main>'''+footer()
(ROOT/'blog.html').write_text(index.replace('↗', ARROW))

# Keep the homepage entry in sync whenever articles are published.
home_path = ROOT/'index.html'
home = home_path.read_text()
latest_publication = max(p['date_published'] for p in POSTS)
home = re.sub(r'(class="journal-new mono" data-published=")[^"]+(" hidden>New</span>)',
              lambda match: match[1] + latest_publication + match[2], home)
home_path.write_text(home)


for p in POSTS:
    prefix=p['prefix']
    graph=[PERSON,{'@type':'Blog','@id':SITE+'blog#blog','url':SITE+'blog','name':'Notes on change'},article_schema(p),{'@type':'BreadcrumbList','itemListElement':[{'@type':'ListItem','position':1,'name':'Home','item':SITE},{'@type':'ListItem','position':2,'name':'Blog','item':SITE+'blog'},{'@type':'ListItem','position':3,'name':p['title'],'item':SITE+p['url']}]}]
    s=head(p['seo_title']+' | '+AUTHOR,p['description'],p['url'],prefix,graph,True)
    if p.get('share_actions'):
        s=s.replace('</head>',f'<link rel="stylesheet" href="{prefix}article-actions.css"><script src="{prefix}article-actions.js" defer></script>\n</head>')
    if p.get('x_embeds'):
        s=s.replace('</head>',f'<link rel="stylesheet" href="{prefix}article-embeds.css"><script src="{prefix}article-embeds.js" defer></script>\n</head>')
    s=s.replace('  <meta property="og:type" content="article">',f'  <meta property="og:type" content="article">\n  <meta property="article:published_time" content="{p["date_published"]}">\n  <meta property="article:modified_time" content="{p["date_modified"]}">')
    s+='<div class="article-progress" aria-hidden="true"></div>'+header(prefix)
    s+=f'''<main id="main-content"><nav class="article-breadcrumb mono" aria-label="Breadcrumb"><a href="{prefix}blog">The blog</a><span aria-hidden="true">/</span><span>{E(p['category'])}</span></nav>
<header class="article-header"><span class="story-kicker mono">Notes on change / {E(p['category'])}</span><h1>{E(p['title'])}</h1><p class="article-deck">{E(p['excerpt'])}</p><div class="article-byline"><a class="article-author" href="/about" rel="author"><span class="article-author-portrait" aria-hidden="true"><img src="/assets/yassine-portrait.png" width="32" height="32" alt=""></span><span>{AUTHOR}</span></a><span>{'Updated ' if p['date_modified']!=p['date_published'] else ''}<time datetime="{p['date_modified']}">{p['date_label']}</time></span><span>{p['minutes']} min read</span></div></header>
<div class="article-layout"><aside class="article-aside" aria-label="Article navigation"><h2 class="mono">In this note</h2><nav class="article-toc" aria-label="Table of contents">'''
    s+=''.join(f'<a href="#{id}">{E(label)}</a>' for id,label in p['toc'])
    s+='''</nav><div class="article-utility"><button class="copy-article" type="button">Copy article link ↗</button><span class="article-copy-status" role="status" aria-live="polite"></span><label class="article-copy-fallback" hidden>Select and copy this link:<input type="text" readonly aria-label="Article URL"></label></div></aside><article class="article-body" aria-label="Article text">'''
    s+=f'<div class="article-takeaway"><span class="mono">What you can use</span><p>{E(p["takeaway"])}</p></div>'+p['body_html']
    s+=f'''<section class="author-note" aria-label="About the author"><img src="{prefix}assets/brand/logo-ivory.png" width="40" height="40" alt=""><div><h2>{AUTHOR}</h2><p>I write about AI strategy, digital transformation and change adoption, with a focus on priorities, ownership and the people involved.</p><a class="text-link" href="/about">Explore my experience <span aria-hidden="true">↗</span></a></div></section></article></div>'''
    s+=invitation(E(p['cta_title']),p['cta_text'],p['cta_subject'])
    s+='<section class="related-notes" aria-labelledby="related-heading"><h2 id="related-heading">Keep the conversation going.</h2><div class="related-grid">'
    for related in POSTS:
        if related is p:continue
        s+=f'<a class="related-link" href="{prefix}{related["url"]}"><span class="mono">{E(related["category"])} / {related["minutes"]} min read</span><h3>{E(related["title"])}</h3><p>{E(related["excerpt"])}</p><span aria-hidden="true">↗</span></a>'
    s+='</div></section></main>'+footer(prefix)
    if p.get('share_actions'):
        actions=(ROOT/'content/article-actions.html').read_text()
        s=s.replace(' min read</span></div></header>', ' min read</span></div>'+actions+'</header>', 1)
    (ROOT/(p['url']+'.html')).parent.mkdir(parents=True,exist_ok=True)
    (ROOT/(p['url']+'.html')).write_text(s.replace('↗', ARROW))

# RSS and sitemap contain only complete public pages, with stable canonical URLs.
ET.register_namespace('atom','http://www.w3.org/2005/Atom')
rss=ET.Element('rss',{'version':'2.0'});channel=ET.SubElement(rss,'channel')
for tag,value in [('title','Notes on change — '+AUTHOR),('link',SITE+'blog'),('description','Practical notes on AI strategy, transformation and leadership.'),('language','en')]:ET.SubElement(channel,tag).text=value
ET.SubElement(channel,'{http://www.w3.org/2005/Atom}link',{'href':SITE+'blog/feed.xml','rel':'self','type':'application/rss+xml'})
for p in POSTS:
    item=ET.SubElement(channel,'item')
    for tag,value in [('title',p['title']),('link',SITE+p['url']),('guid',SITE+p['url']+'.html'),('description',p['excerpt']),('category',p['category']),('pubDate',format_datetime(datetime.combine(date.fromisoformat(p['date_published']),datetime.min.time(),tzinfo=timezone.utc)))]:ET.SubElement(item,tag).text=value
ET.indent(rss,space='  ');ET.ElementTree(rss).write(ROOT/'blog/feed.xml',encoding='utf-8',xml_declaration=True)
for p in POSTS:print(p['url'],p['words'],'words,',p['minutes'],'min read')
import subprocess
subprocess.run(['node', str(ROOT/'scripts/build-seo.cjs')], check=True)
print(f'Built blog index, {len(POSTS)} articles, RSS and sitemap.')
