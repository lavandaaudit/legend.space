#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
IBONARIUM PRESS — автоматизована щоденна газета.

Щодня вранці за Києвом (щойно спрацьовує щоденний workflow) скрипт:
  1. збирає новини з RSS-джерел України та світу;
  2. сортує за категоріями: Україна, світ, політика, економіка,
     технології, культура, спорт;
  3. складає короткі статті та підбирає фотографії;
  4. верстає 4 сторінки A3 (2 розвороти) — сітка залежить від дня
     та набору новин, тому випуск кожного дня інший;
  5. генерує PDF, прев'ю розворотів і дані для сайту (issues/data.js).

Запуск:  python3 scripts/generate_newspaper.py [--date YYYY-MM-DD] [--no-images]
"""

import argparse
import hashlib
import html
import io
import json
import math
import os
import random
import re
import subprocess
import sys
import time
from collections import deque
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import feedparser
import requests
from PIL import Image, ImageDraw, ImageEnhance, ImageFont, ImageOps

try:
    from zoneinfo import ZoneInfo
    KYIV = ZoneInfo('Europe/Kyiv')
except Exception:
    KYIV = timezone(timedelta(hours=2))

# ---------------------------------------------------------------- шляхи
BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ISSUES = os.path.join(BASE, 'issues')
PREVIEWS = os.path.join(ISSUES, 'previews')
META_DIR = os.path.join(ISSUES, 'meta')
TMP = os.path.join(ISSUES, '.tmp')
for d in (ISSUES, PREVIEWS, META_DIR, TMP):
    os.makedirs(d, exist_ok=True)

UA = ('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) '
      'Chrome/124.0 Safari/537.36 IBONARIUM/1.1')

# ---------------------------------------------------------------- категорії
# 16 рубрик: базові сім + оборона, суспільство, наука, здоровʼя, крипто,
# кібератаки, ШІ + європейська політика (№ 15) і європейський книжковий
# ринок (№ 16).
CATS = ['ukraine', 'war', 'world', 'politics', 'society', 'economy',
        'tech', 'science', 'health', 'culture', 'sport', 'crypto',
        'cyber', 'ai', 'eupo', 'books']
CAT_LABEL = {
    'ukraine': 'УКРАЇНА', 'war': 'ОБОРОНА', 'world': 'СВІТ',
    'politics': 'ПОЛІТИКА', 'society': 'СУСПІЛЬСТВО', 'economy': 'ЕКОНОМІКА',
    'tech': 'ТЕХНОЛОГІЇ', 'science': 'НАУКА', 'health': "ЗДОРОВ'Я",
    'culture': 'КУЛЬТУРА', 'sport': 'СПОРТ', 'crypto': 'КРИПТО',
    'cyber': 'КІБЕРАТАКИ', 'ai': 'ШІ',
    'eupo': 'ЄВРОПЕЙСЬКА ПОЛІТИКА', 'books': 'КНИЖКОВИЙ РИНОК',
}
# колір рубрики (кікери, рубрики, смуги, чіпи сайту) — друкований набір
CAT_COLOR = {
    'ukraine': '#B42B1E', 'war': '#37465B', 'world': '#1D5F8A',
    'politics': '#6B3FA0', 'society': '#8D5B2C', 'economy': '#1E7A45',
    'tech': '#0F7F91', 'science': '#66801C', 'health': '#B03A67',
    'culture': '#9A4E9E', 'sport': '#C2570B', 'crypto': '#B7791F',
    'cyber': '#3C3C8F', 'ai': '#C01F5C',
    'eupo': '#003399',   # синій прапора ЄС
    'books': '#6B2737',  # винний/шкіряний — колір книжкової обкладинки
}

# RSS-джерела. cat — категорія за замовчуванням; force=True — фід тематичний,
# категорія фіксована; w — вага джерела при оцінюванні. Фіди, що не відповіли,
# пропускаються без помилки (газета виходить з того, що вдалося зібрати).
FEEDS = [
    # --- Україна ---
    dict(url='https://www.pravda.com.ua/rss/', name='Українська правда', lang='uk', cat='ukraine', w=3),
    dict(url='https://www.epravda.com.ua/rss/', name='Економічна правда', lang='uk', cat='economy', force=True, w=2),
    dict(url='https://news.liga.net/all/rss', name='LIGA.net', lang='uk', cat='ukraine', w=2),
    dict(url='https://suspilne.media/rss/all.rss', name='Суспільне', lang='uk', cat='ukraine', w=3),
    dict(url='https://www.rbc.ua/ukr/rss/all.rss', name='RBC-Україна', lang='uk', cat='ukraine', w=2),
    dict(url='https://tsn.ua/rss', name='ТСН', lang='uk', cat='ukraine', w=1),
    dict(url='https://hromadske.ua/rss', name='Hromadske', lang='uk', cat='ukraine', w=2),
    dict(url='https://24tv.ua/rss', name='24 канал', lang='uk', cat='ukraine', w=1),
    dict(url='https://nv.ua/ukr/rss/all.xml', name='NV', lang='uk', cat='ukraine', w=2),
    dict(url='https://gazeta.ua/rss', name='Gazeta.ua', lang='uk', cat='ukraine', w=2),
    dict(url='https://mil.in.ua/uk/feed/', name='Мілітарний', lang='uk', cat='war', force=True, w=3),
    dict(url='https://armyinform.com.ua/feed/', name='АрміяInform', lang='uk', cat='war', force=True, w=2),
    dict(url='https://dev.ua/rss', name='Dev.ua', lang='uk', cat='tech', force=True, w=2),
    dict(url='https://ain.ua/feed/', name='AIN.UA', lang='uk', cat='tech', force=True, w=1),
    # --- Україна (англійською) ---
    dict(url='https://euromaidanpress.com/feed/', name='Euromaidan Press', lang='en', cat='ukraine', w=2),
    # --- Світ ---
    dict(url='https://feeds.bbci.co.uk/news/world/rss.xml', name='BBC World', lang='en', cat='world', w=3),
    dict(url='https://feeds.bbci.co.uk/news/politics/rss.xml', name='BBC Politics', lang='en', cat='politics', force=True, w=2),
    dict(url='https://feeds.bbci.co.uk/news/business/rss.xml', name='BBC Business', lang='en', cat='economy', force=True, w=2),
    dict(url='https://feeds.bbci.co.uk/news/technology/rss.xml', name='BBC Technology', lang='en', cat='tech', force=True, w=2),
    dict(url='https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml', name='BBC Culture', lang='en', cat='culture', force=True, w=2),
    dict(url='https://feeds.bbci.co.uk/sport/rss.xml', name='BBC Sport', lang='en', cat='sport', force=True, w=2),
    dict(url='https://feeds.bbci.co.uk/news/science_and_environment/rss.xml', name='BBC Science', lang='en', cat='science', force=True, w=2),
    dict(url='https://feeds.bbci.co.uk/news/health/rss.xml', name='BBC Health', lang='en', cat='health', force=True, w=2),
    dict(url='https://phys.org/rss-feed/', name='Phys.org', lang='en', cat='science', force=True, w=2),
    dict(url='https://cointelegraph.com/rss', name='Cointelegraph', lang='en', cat='crypto', force=True, w=2),
    dict(url='https://www.theguardian.com/world/rss', name='The Guardian', lang='en', cat='world', w=3),
    dict(url='https://www.theguardian.com/uk/business/rss', name='Guardian Business', lang='en', cat='economy', force=True, w=2),
    dict(url='https://www.theguardian.com/uk/culture/rss', name='Guardian Culture', lang='en', cat='culture', force=True, w=2),
    dict(url='https://www.theguardian.com/politics/rss', name='Guardian Politics', lang='en', cat='politics', force=True, w=2),
    dict(url='https://www.theguardian.com/uk/sport/rss', name='Guardian Sport', lang='en', cat='sport', force=True, w=2),
    # Guardian: наука й технології мають ще один стабільний канал, крім BBC —
    # інакше рубрики, чий фід на день збоїв, виходять порожніми (tech/science: 0)
    dict(url='https://www.theguardian.com/science/rss', name='Guardian Science', lang='en', cat='science', force=True, w=2),
    dict(url='https://www.theguardian.com/uk/technology/rss', name='Guardian Technology', lang='en', cat='tech', force=True, w=2),
    dict(url='https://www.theguardian.com/books/rss', name='Guardian Books', lang='en', cat='books', force=True, w=2),
    dict(url='https://www.aljazeera.com/xml/rss/all.xml', name='Al Jazeera', lang='en', cat='world', w=3),
    dict(url='https://rss.nytimes.com/services/xml/rss/nyt/World.xml', name='NYT World', lang='en', cat='world', w=3),
    dict(url='https://rss.nytimes.com/services/xml/rss/nyt/Business.xml', name='NYT Business', lang='en', cat='economy', force=True, w=2),
    dict(url='https://rss.nytimes.com/services/xml/rss/nyt/Technology.xml', name='NYT Technology', lang='en', cat='tech', force=True, w=2),
    dict(url='https://rss.nytimes.com/services/xml/rss/nyt/Arts.xml', name='NYT Arts', lang='en', cat='culture', force=True, w=2),
    dict(url='https://rss.nytimes.com/services/xml/rss/nyt/Sports.xml', name='NYT Sports', lang='en', cat='sport', force=True, w=2),
    dict(url='https://rss.dw.com/xml/rss-en-all', name='DW', lang='en', cat='world', w=2),
    dict(url='https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100003114', name='CNBC', lang='en', cat='economy', force=True, w=2),
    # --- ШІ (спеціалізовані фіди — ПЕРЕД загальним TechCrunch, інакше
    #     дедуплікація сховає AI-новини в основний фід) ---
    dict(url='https://techcrunch.com/category/artificial-intelligence/feed/', name='TechCrunch AI', lang='en', cat='ai', force=True, w=2),
    dict(url='https://venturebeat.com/category/ai/feed/', name='VentureBeat AI', lang='en', cat='ai', force=True, w=2),
    dict(url='https://techcrunch.com/feed/', name='TechCrunch', lang='en', cat='tech', force=True, w=2),
    # --- Кібератаки / безпека ---
    dict(url='https://www.bleepingcomputer.com/feed/', name='BleepingComputer', lang='en', cat='cyber', force=True, w=2),
    dict(url='https://feeds.feedburner.com/TheHackersNews', name='The Hacker News', lang='en', cat='cyber', force=True, w=2),
    dict(url='https://www.securityweek.com/feed/', name='SecurityWeek', lang='en', cat='cyber', force=True, w=2),
    # --- Європейська політика (ЄС, Німеччина, Франція) ---
    dict(url='https://www.politico.eu/feed/', name='Politico Europe', lang='en', cat='eupo', force=True, w=3),
    dict(url='https://www.eurointegration.com.ua/rss/', name='Європейська правда', lang='uk', cat='eupo', force=True, w=3),
    dict(url='https://rss.dw.com/xml/rss-en-eu', name='DW Євросоюз', lang='en', cat='eupo', force=True, w=2),
    dict(url='https://rss.dw.com/xml/rss-en-ger', name='DW Німеччина', lang='en', cat='eupo', force=True, w=2),
    # --- Європейський книжковий ринок (новини книжкової індустрії) ---
    # Читомо — українською без перекладу: рубрика «КНИЖКИ» не залежить від
    # доступності Google-перекладача і завжди має укр-мовний матеріал.
    dict(url='https://chytomo.org/feed/', name='Читомо', lang='uk', cat='books', force=True, w=3),
    dict(url='https://www.boersenblatt.net/rss/', name='Börsenblatt', lang='de', cat='books', force=True, w=3),
    dict(url='https://lithub.com/feed/', name='Literary Hub', lang='en', cat='books', force=True, w=2),
    dict(url='https://rss.nytimes.com/services/xml/rss/nyt/Books.xml', name='NYT Books', lang='en', cat='books', force=True, w=2),
]

# ключові слова категоризації для загальних фідів (у нижньому регістрі,
# апострофи з тексту вилучаються перед пошуком). Порядок перевірки — від
# вузьких рубрик до широких: спорт → крипто → здоровʼя → тех → книжковий
# ринок → економіка → оборона → європолітика → культура → політика →
# Україна → наука → суспільство.
KW = {
    'sport': [
        'футбол', 'матч', 'турнір', 'чемпіон', 'олімп', 'бокс', 'тенніс', 'теніс',
        'формула-1', 'формула 1', 'ф1', 'трансфер', 'кубок', 'ліга чемпіонів',
        'гравц', 'футбольн', 'ворота', 'гол у', 'sport', 'football', 'soccer',
        'championship', 'olympic', 'tennis', 'boxing', 'formula', 'nba', 'nhl',
        'cricket', 'rugby', 'f1 race', 'grand prix',
    ],
    'crypto': [
        'криптовал', 'биткоїн', 'біткоїн', 'стейблкоїн', 'блокчейн', 'blockchain',
        'bitcoin', 'ethereum', 'crypto', 'stablecoin', 'binance', 'tether',
        'web3', 'децентралізовані фінанси',
    ],
    'cyber': [
        'кібер', 'хакер', 'кібератак', 'кібербезпек', 'кіберполіц',
        'ransomware', 'фішинг', 'phishing', 'малвер', 'malware',
        'data breach', 'витік даних', 'ddos', 'ботнет', 'botnet',
        'нульовий день', 'zero-day', 'zero day', 'cyberattack',
        'cyber attack', 'cybersecurity', 'spyware', 'даркнет', 'dark web',
        'шифр-вимагач', 'backdoor', 'бэкдор',
    ],
    'ai': [
        'штучний інтелект', 'нейромереж', 'моделі штучного', 'машинне навчання',
        'gpt', 'openai', 'chatgpt', 'gemini', 'claude', 'anthropic',
        'midjourney', 'deepseek', 'llm', 'deepfake', 'дипфейк',
        'artificial intelligence', 'ai model', 'ai agent', 'ai chatbot',
        'генеративн',
    ],
    'health': [
        'здоров', 'медик', 'лікарн', 'хвороб', 'вакцин', 'епідем', 'медичн',
        'пацієнт', 'лікар', 'діагноз', 'health', 'hospital', 'vaccine',
        'disease', 'virus', 'cancer', 'patients', 'doctors', 'measles', 'flu',
    ],
    'tech': [
        'технолог', 'штучний інтелект', 'смартфон', 'програм', 'стартап',
        'кібер', 'хакер', 'напівпровідник', 'чип', 'інтернет', 'додаток',
        'відеогра', 'геймер', 'чат-бот', 'нейромереж', 'openai', 'chatgpt',
        'artificial intelligence', 'chip', 'software', 'cyber', 'hacker',
        'startup', 'semiconductor', 'robot', 'quantum', 'app store', 'iphone',
        'android', 'spacex', 'nasa',
    ],
    'culture': [
        'фільм', 'серіал', 'фестивал', 'музик', 'концерт', 'альбом', 'книга',
        'театр', 'вистав', 'мистецтв', 'музей', 'художн', 'оскар', 'греммі',
        'біенале', 'премєр', 'film', 'movie', 'series', 'festival', 'music',
        'album', 'concert', 'theatre', 'theater', 'exhibition', 'museum',
        'oscars', 'grammy', 'novel', 'sculpture', 'gallery',
    ],
    'economy': [
        'економ', 'гривн', 'курс ', 'долар', 'інфляц', 'бюджет', 'банк',
        'нафт', 'енерг', 'ринок', 'акц', 'торгівл', 'інвест', 'податк',
        'тариф', 'ціна', 'дефолт', 'econom', 'inflation', 'market', 'stock',
        'gdp', 'tariff', 'trade', 'oil', 'energy', 'currency', 'central bank',
        'interest rate', 'ipo', 'bank', 'prices', 'eurozone', 'recession',
    ],
    'eupo': [
        'єврокоміс', 'європарламент', 'європейський союз', 'євросоюз',
        'європейських', 'брюссель', 'німеччин', 'берлін', 'бундестаг',
        'канцлер', 'мерц', 'шольц', 'макрон', 'франці', 'французьк', 'париж',
        'елісейськ', 'deutschland',
        'european union', 'european commission', 'european parliament',
        'eu summit', 'eurogroup', 'brussels', 'berlin', 'germany', 'german',
        'france', 'french', 'macron', 'merz', 'scholz', 'bundestag',
        'bundeskanzler', 'von der leyen', 'elysee',
    ],
    'books': [
        'книжков', 'книга', 'книг', 'видавництв', 'видавниц', 'бестселер',
        'букер', 'літературн', 'премію з літератур', 'нобелівська премія з',
        'бібліотек', 'ярмарок у', 'publishing', 'publisher', 'book fair',
        'book market', 'bookstore', 'bookshop', 'bestseller', 'booker prize',
        'book prize', 'literary', 'hardcover', 'paperback',
        'frankfurter buchmesse', 'book industry', 'buchmesse', 'buchmarkt',
    ],
    'war': [
        'війна', 'воєнн', 'оборон', 'зсу', 'збройн', 'генштаб', 'фронт',
        'артилер', 'дрон', 'ракет', 'боєприпас', 'військов', 'бпла', 'пво',
        'обстріл', 'зенітн', 'міномет', 'наступ', 'деокупац', 'окупант',
        'гарнізон', 'флот', 'повітряні сили', 'мобілізац', 'партизон',
        'war', 'military', 'defense', 'defence', 'drone', 'missile',
        'artillery', 'front line', 'troops', 'shelling', 'airstrike',
        'drone attack', 'armed forces',
    ],
    'politics': [
        'парламент', 'рада', 'указ', 'санкц', 'вибор', 'президент', 'міністр',
        'закон', 'політич', 'дипломат', 'саміт', 'переговор', 'ратифікац',
        'омбудсмен', 'g7', 'g20', 'nato', 'євросоюз', 'оон', 'parliament',
        'election', 'sanction', 'president', 'minister', 'summit', 'talks',
        'diplomat', 'government', 'policy', 'senate', 'congress', 'referendum',
    ],
    'ukraine': [
        'україн', 'ukrain', 'київ', 'kyiv', 'харків', 'одес', 'дніпр', 'львів',
        'запоріж', 'донец', 'луган', 'крим', 'маріупол', 'бахмут', 'чернігів',
        'сум', 'полтав', 'вінниц', 'миколаїв', 'херсон', 'повітряна тривога',
        'пвід',
    ],
    'science': [
        'науков', 'вчени', 'космос', 'фізик', 'біолог', 'археолог', 'клімат',
        'дослідник', 'science', 'scientist', 'researchers', 'astronom',
        'physics', 'biology', 'geology', 'archaeologist', 'study finds',
        'superconductor', 'fossil',
    ],
    'society': [
        'суддя', 'судов', 'поліц', 'погранич', 'населення', 'демограф',
        'освіта', 'школ', 'університет', 'студент', 'пожеж', 'корупц',
        'мітинг', 'протест', 'релігі', 'церква', 'евакуац', 'переселен',
        'погода', 'безпека на дорогах', 'court', 'police', 'protest',
        'school', 'university', 'education', 'weather', 'firefighter',
        'arrested', 'prosecutor',
    ],
}

MONTHS_GEN = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня',
              'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня']
WEEKDAYS = ['понеділок', 'вівторок', 'середа', 'четвер', 'пʼятниця',
            'субота', 'неділя']


def fmt_date_uk(d):
    return f'{WEEKDAYS[d.weekday()].capitalize()}, {d.day} {MONTHS_GEN[d.month - 1]} {d.year} року'


def fmt_date_upper(d):
    return f'{WEEKDAYS[d.weekday()].upper()}, {d.day:02d} {MONTHS_GEN[d.month - 1].upper()} {d.year}'


# ---------------------------------------------------------------- текст
_PUNCT = re.compile(r'[«»„“”"\'()\[\]:;,.!?…\-–—/\\|]')
_TAIL_PHRASES = ('Читайте також', 'Дивіться також', 'Читайте ще', 'Дивись також',
                 'Read more', 'Continue reading', 'See also', 'Follow us',
                 'Subscribe', 'Смотрите также', 'Фото:', 'Video:', 'Смотрите:')


def esc(s):
    return html.escape(s or '', quote=False)


WEIRD_WS = re.compile('[\u00a0\u2000-\u200b\u202f\u205f\u3000\u2028\u2029\ufeff]')


def norm(s):
    """Нормалізація: прибрати нерозривні/приховані пробіли та soft hyphen,
    звести все до звичайних пробілів (інакше ReportLab зливає слова в
    нескінченні токени і верстка «роз'їжджається»)."""
    s = (s or '').replace('\xad', '')
    s = WEIRD_WS.sub(' ', s)
    return re.sub(r'\s+', ' ', s).strip()


def title_key(s):
    return re.sub(r'\s+', '', _PUNCT.sub('', (s or '').lower()))[:48]


# ------------------------------------------------------- нечітке антидублювання
_STOP = set('''a an and at by for from in into of on onto over the to with without
that this these those what which who whom whose why how is are was were be been
being have has had do does did will would can could should may might must not no
nor so than then too very just also about after before between during through
under above up down out off again further once here there when where both each
і та й але але та щоб що це цей ця ці того тому цих цій як би чи або лібо
без до для за з із йз ко між на про по о у в із-з через після раніше коли де
нові нова новий всі весь уся свій його її їх наш ваш мій твій один два три
report says said new latest update'''.split())
_STEM_END = re.compile(r'(ами|ями|ові|еві|ому|ими|ими|ах|ях|ов|ів|ей|їй|ам|ям|'
                       r'ий|ій|ая|ое|ые|ую|ою|ею|им|им|а|я|и|і|у|ю|е|о|ь|й|ї)$')
_STEM_RE = re.compile(r'[^\W\d_]+', re.U)


def title_stems(s, first=8):
    """Ключові основи заголовка (без стоп-слів, з обрізаними закінченнями)."""
    out, seen = [], set()
    for w in _STEM_RE.findall((s or '').lower()):
        if len(w) < 4 or w in _STOP:
            continue
        stem = _STEM_END.sub('', w)[:7]
        if len(stem) < 3 or stem in seen:
            continue
        seen.add(stem)
        out.append(stem)
        if len(out) >= first:
            break
    return set(out)


def is_dup_title(t1, t2):
    """Один сюжет у різних джерелах: «Землетрус забрав життя десятків людей
    на північному заході Китаю» vs «Землетрус у Китаї забрав життя 61 людини…».
    Порівнюємо основи слів: коефіцієнт перетину ≥ 0.5 при ≥3 спільних."""
    a, b = title_stems(t1), title_stems(t2)
    if not a or not b:
        return False
    inter = len(a & b)
    if inter < min(3, min(len(a), len(b))):
        return False
    return inter / min(len(a), len(b)) >= 0.5


def dedupe_stories(stories):
    """Жадібне вилучення дублікатів: сортуємо за оцінкою, лишаємо кращу версію
    сюжету (спочатку точні збіги, потім нечіткі за основами заголовка).
    Виняток: той самий сюжет у спеціалізованому фіді (ШІ, кібератаки) виграє
    у версії з загального фіду, навіть якщо та набрала трохи більше балів —
    інакше вузькі рубрики залишаються порожніми."""
    special = ('ai', 'cyber', 'eupo', 'books')
    pool = {}
    for st in stories:
        k = title_key(st['title'])
        if not k:
            continue
        cur = pool.get(k)
        if cur is None:
            pool[k] = st
            continue
        cur_sp = cur.get('force_cat') in special
        st_sp = st.get('force_cat') in special
        if st_sp and not cur_sp and st['score'] >= cur['score'] - 6:
            pool[k] = st
        elif st['score'] > cur['score']:
            pool[k] = st
    uniq = sorted(pool.values(), key=lambda s: s['score'], reverse=True)
    kept = []
    for st in uniq:
        if any(is_dup_title(st['title'], k['title']) for k in kept):
            continue
        kept.append(st)
    return kept


def clean_text(raw):
    s = raw or ''
    s = re.sub(r'(?is)<(script|style)\b.*?</\1>', ' ', s)
    s = re.sub(r'(?s)<[^>]+>', ' ', s)
    s = html.unescape(s)
    for p in _TAIL_PHRASES:
        i = s.find(p)
        if i > 40:
            s = s[:i]
    s = norm(s)
    return s


def sentences(text):
    parts = re.split(r'(?<=[.!?…])\s+(?=[«"„А-ЯЄІЇA-Z0-9])', norm(text))
    return [p.strip() for p in parts if len(p.strip()) > 1]


def clean_title(t):
    t = norm(t)
    t = re.sub(r'\s*[—–|]\s*[A-ZА-ЯЄІЇ][\w\s.\-]{2,36}$', '', t)
    t = re.sub(r'\s*\((?:фото|відео|онлайн|update|оновлено)\).{0,60}$', '', t, flags=re.I)
    return t[:180].strip(' -–—:;|')


def first_sentence(text, maxlen=220):
    ss = sentences(text)
    if not ss:
        return ''
    s0 = ss[0]
    if len(s0) > maxlen:
        cut = s0[:maxlen].rsplit(' ', 1)[0]
        s0 = cut + '…'
    return s0


# ---------------------------------------------------------------- збір новин
IMG_EXT = re.compile(r'\.(jpe?g|png|webp)(\?|$)', re.I)
IMG_TAG = re.compile(r'<img[^>]+src=["\']?(https?://[^"\'> ]+)', re.I)

# Файли-заглушки, які фіди віддають замість фото матеріалу: Суспільне, наприклад,
# майже до кожної новини прикладає default.jpg — темну заставку «СУСПІЛЬНЕ
# НОВИНИ» з логотипом. Такий кадр у газеті виглядає як «закрите» фото, тому
# ці URL відсіюємо ще на етапі збору (разом із логотипами й аватарами нижче).
PLACEHOLDER_RX = re.compile(
    r'/(default|placeholder|noimage|no-image|no_image|noimageavailable|'
    r'stub|blank|empty)\.[a-z0-9]{2,5}(\?|$)', re.I)


def entry_images(e):
    urls = []
    for m in (getattr(e, 'media_content', None) or []):
        u = m.get('url')
        if u:
            urls.append(u)
    for m in (getattr(e, 'media_thumbnail', None) or []):
        u = m.get('url')
        if u:
            urls.append(u)
    for enc in (getattr(e, 'enclosures', None) or []):
        u = enc.get('href') or enc.get('url')
        if u:
            urls.append(u)
    m = IMG_TAG.search((e.get('summary') or '') + ' ' + (e.get('description') or ''))
    if m:
        urls.append(m.group(1))
    out, seen = [], set()
    for u in urls:
        if u.startswith('//'):
            u = 'https:' + u
        low = u.lower()
        if u.startswith('http') and IMG_EXT.search(u) and \
                'logo' not in low and 'sprite' not in low and 'avatar' not in low and '.svg' not in low \
                and not PLACEHOLDER_RX.search(low):
            if u not in seen:
                seen.add(u)
                out.append(u)
    return out


def fetch_feed(feed):
    try:
        r = requests.get(
            feed['url'], timeout=14,
            headers={'User-Agent': UA,
                     'Accept': 'application/rss+xml, application/xml;q=0.9, */*;q=0.8'})
        r.raise_for_status()
        return feed, feedparser.parse(r.content), None
    except Exception as e:
        return feed, None, str(e)[:140]


def parse_entries(feed, parsed):
    out = []
    for e in (parsed.entries or [])[:40]:
        title = clean_title(e.get('title'))
        if not title or len(title) < 12:
            continue
        published = None
        pt = e.get('published_parsed') or e.get('updated_parsed')
        if pt:
            try:
                published = datetime.fromtimestamp(time.mktime(pt), tz=timezone.utc)
            except Exception:
                published = None
        out.append(dict(
            title=title,
            link=e.get('link') or '',
            summary=clean_text(e.get('summary') or e.get('description') or ''),
            published=published,
            source=feed['name'], lang=feed['lang'], weight=feed.get('w', 1),
            force_cat=feed['cat'] if feed.get('force') else None,
            default_cat=feed.get('cat'),
            images=entry_images(e),
        ))
    return out


def classify(st):
    if st['force_cat']:
        return st['force_cat']
    text = (st['title'] + ' ' + st['summary'][:400]).lower()
    text = text.replace('’', '').replace("'", '').replace('ʼ', '')
    for cat in ('sport', 'crypto', 'cyber', 'ai', 'health', 'tech', 'books',
                'economy', 'war', 'eupo', 'culture', 'politics', 'ukraine',
                'science', 'society'):
        for kw in KW[cat]:
            if kw in text:
                return cat
    if st['lang'] == 'uk':
        return 'ukraine'
    return st.get('default_cat') or 'world'


# астрологія й гороскопи — не новини: відсіюємо ще в пулі, щоб вони не
# потрапляли ні у смуги, ні у короткі блоки, ні у стрічку сайту.
# Тільки надійні якорі (без «рак»/«риби»/«повний місяць» — ті медичні,
# рибні й астрономічні легітимні новини не чіпаємо).
HORO_RX = re.compile(
    r'гороскоп|зодіа|ретроградн|асцендент|натальн\w* карта|карта дня|'
    r'східний календар|вищі сили|щасливчик\w* тижн|найщасливіш\w* (тижн|день|знак)|'
    r'місяц\w* у (тельц|близнюк|раці|леві|діві|терезі|скорпіоні|стрільц|'
    r'козероз|водолії|рибах|овні|весах)|'
    r'вогнян\w* (вівц|щур|бик|тигр|кролик|дракон|змії|кози|мавпи|півн|собак|свин)',
    re.I)


def is_horoscope(st):
    t = st['title'] or ''
    return bool(HORO_RX.search(t) or HORO_RX.search((st['summary'] or '')[:200]))


def score(st):
    s = 2 * st['weight']
    if st['images']:
        s += 3
    if st['published']:
        age = max(0.0, (datetime.now(timezone.utc) - st['published']).total_seconds() / 3600)
        s += max(0.0, 4 - age / 4)
    if 35 <= len(st['title']) <= 120:
        s += 2
    if len(st['summary']) > 140:
        s += 1
    return s


def collect_news(max_stories=90):
    feeds = FEEDS
    results = []
    with ThreadPoolExecutor(max_workers=12) as ex:
        for feed, parsed, err in ex.map(fetch_feed, feeds):
            if err or parsed is None:
                print(f'  [!] {feed["name"]}: {err or "порожня відповідь"}')
                continue
            n = len(parsed.entries or [])
            results.extend(parse_entries(feed, parsed))
            print(f'  [+] {feed["name"]}: {n} записів')
    if not results:
        return []
    for i, st in enumerate(results):
        st['category'] = classify(st)
        st['score'] = score(st)
        # матеріал має тіло статті? без анотації заголовок не стає «статтею»
        st['has_body'] = len(st.get('summary') or '') >= 60
        st['id'] = f"{title_key(st['title'])[:40]}-{i}"
    # гороскопи, знаки зодіаку й астрологія — геть з випуску
    astro = [st for st in results if is_horoscope(st)]
    if astro:
        print(f'  [~] гороскопи й астрологію відфільтровано: {len(astro)} шт.')
        results = [st for st in results if st not in astro]
    uniq = dedupe_stories(results)
    if len(uniq) > max_stories:
        # вузькі рубрики не викидаємо за борт: у кожної спеціалізованої
        # категорії своя квота — рубрика заповнена, але не витісняє
        # загальнонасичені (спорт, крипто, оборона…)
        quota = {'ai': 5, 'cyber': 9, 'eupo': 12, 'books': 8}
        kept_sp, taken = [], {}
        for s in uniq:
            fc = s.get('force_cat')
            if fc in quota and taken.get(fc, 0) < quota[fc]:
                kept_sp.append(s)
                taken[fc] = taken.get(fc, 0) + 1
        sp_ids = {s['id'] for s in kept_sp}
        rest = [s for s in uniq if s['id'] not in sp_ids]
        uniq = sorted(rest[:max_stories - len(kept_sp)] + kept_sp,
                      key=lambda s: s['score'], reverse=True)
    return uniq


# ---------------------------------------------------------------- зображення
# URL, що вже розпізнано як заставку/логотип (мемо в межах процесу: одне фото
# перевіряється один раз, навіть якщо його брали кілька блоків верстки)
_IMG_BLOCKED = set()


def is_brand_screen(im):
    """Чи схожий кадр на заставку телеканалу / плакат-картку (логотип і текст
    на темному тлі).

    Ознаки заставки (калібровано на заставці «СУСПІЛЬНЕ НОВИНИ» та
    промо-картках телеканалів): темне тло (>55% пікселів майже чорні),
    невелика частка світлого тексту/логотипа, майже немає кольорового
    сюжету і велика однорідність — щонайменше 38% кадру лежить у вузькій
    смузі яскравості навколо моди (пласке тло). Реальне фото — навіть
    темний нічний або ч/б кадр — має «шумний» тоновий розкид: у перевірених
    знімків однорідність не перевищує 0.35, у заставок — не нижче 0.41.
    """
    try:
        rgb = im.convert('RGB').resize((64, 36))
        px = list(rgb.getdata())
    except Exception:
        return False
    n = len(px) or 1
    dark = lit = colorful = 0
    hist = [0] * 256
    for r, g, b in px:
        v = (r * 299 + g * 587 + b * 114) // 1000
        hist[v] += 1
        if v < 46:
            dark += 1
        elif v > 205:
            lit += 1
        if max(r, g, b) - min(r, g, b) > 36:
            colorful += 1
    mode = max(range(256), key=lambda i: hist[i])
    uniform = sum(hist[max(0, mode - 3):mode + 4]) / n
    return (dark / n >= 0.55 and lit / n <= 0.30 and colorful / n <= 0.10
            and uniform >= 0.38)


def prep_image(url, ratio, max_w=1500):
    if url in _IMG_BLOCKED:
        return None
    key = hashlib.md5(f'{url}|{ratio:.2f}'.encode()).hexdigest()[:16] + '.jpg'
    path = os.path.join(TMP, key)
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return path
    try:
        r = requests.get(url, timeout=12, headers={'User-Agent': UA})
        r.raise_for_status()
        im = Image.open(io.BytesIO(r.content))
        im.load()
        im = im.convert('RGB')
        if is_brand_screen(im):
            # заставка з логотипом замість фото — іншу верстку не засмічує,
            # а матеріал отримає наступне своє зображення (якщо воно є)
            _IMG_BLOCKED.add(url)
            print(f'  [~] заставка-логотип замість фото — пропускаю: {url[:90]}')
            return None
        w, h = im.size
        if w < 300 or h < 180:
            return None
        cur = w / h
        if cur > ratio:
            nw = int(h * ratio)
            x0 = (w - nw) // 2
            im = im.crop((x0, 0, x0 + nw, h))
        else:
            nh = int(w / ratio)
            top = max(0, int((h - nh) * 0.30))
            im = im.crop((0, top, w, top + nh))
        if im.width > max_w:
            im = im.resize((max_w, max(1, int(max_w / ratio))), Image.LANCZOS)
        im = ImageEnhance.Color(im).enhance(0.82)      # легке знебарвлення під друк
        im = ImageEnhance.Contrast(im).enhance(1.06)
        im.save(path, 'JPEG', quality=84)
        return path
    except Exception:
        return None


# ---------------------------------------------------------------- верстка A3
from reportlab.lib.pagesizes import A3
from reportlab.lib.colors import HexColor
from reportlab.lib.enums import TA_JUSTIFY, TA_LEFT, TA_CENTER
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.pdfmetrics import registerFontFamily, stringWidth
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas as pdfcanvas
from reportlab.platypus import Paragraph

PW, PH = A3          # 841.89 × 1190.55 — портретна A3
M = 42.0             # поля
GUT = 13.0           # міжколонник
CW = (PW - 2 * M - 4 * GUT) / 5.0   # колонка 5-колонкової сітки ≈ 141.2
OT = 50.0            # верх контенту (відступ від верху аркуша)
OB = 52.0            # низ контенту
INK = HexColor('#181511')
PAPER = HexColor('#f9f6ee')
GRAY = HexColor('#6f6a60')


def cat_color(cat):
    return HexColor(CAT_COLOR.get(cat, '#37465B'))


def tint(hex_color, frac=0.14):
    """Світла підкладка: колір рубрики, розведений папером (frac — частка кольору)."""
    c = HexColor(hex_color) if isinstance(hex_color, str) else hex_color
    r, g, b = c.red, c.green, c.blue
    pr, pg, pb = PAPER.red, PAPER.green, PAPER.blue
    mix = lambda a, b_: round(255 * (a + (b_ - a) * frac))
    return HexColor('#%02x%02x%02x' % (mix(pr, r), mix(pg, g), mix(pb, b)))

HEAD_SIZES = {
    # кеглі зменшено на крок (~8%): заголовки вміщуються целиком,
    # а на смугах лишається більше місця для тексту й рубрик
    'lead': [42, 38, 34, 31, 28, 25, 22],
    'big': [27, 25, 23, 21, 19, 18],
    'mid': [18.5, 17.5, 16.5, 15.5, 14.5, 14],
    'small': [13.5, 13, 12.5, 12, 11.5],
}
HEAD_MAXH = {'lead': 132, 'big': 84, 'mid': 56, 'small': 42}

ST = {}


def colrect(i, span, x0=M):
    return x0 + i * (CW + GUT), span * CW + (span - 1) * GUT


def _find_font(*names):
    low = [n.lower() for n in names]
    for root in ('/usr/share/fonts/truetype', '/usr/share/fonts', os.path.expanduser('~/.fonts')):
        if not os.path.isdir(root):
            continue
        for dp, _, fs in os.walk(root):
            for f in fs:
                if f.lower() in low:
                    return os.path.join(dp, f)
    return None


def register_fonts():
    pairs = [
        ('Serif', ('liberationserif-regular.ttf', 'dejavuserif.ttf')),
        ('Serif-Bold', ('liberationserif-bold.ttf', 'dejavuserif-bold.ttf')),
        ('Serif-Italic', ('liberationserif-italic.ttf', 'dejavuserif-italic.ttf', 'dejavuserif-oblique.ttf')),
        ('Serif-BoldItalic', ('liberationserif-bolditalic.ttf', 'dejavuserif-bolditalic.ttf')),
        ('Sans', ('liberationsans-regular.ttf', 'dejavusans.ttf')),
        ('Sans-Bold', ('liberationsans-bold.ttf', 'dejavusans-bold.ttf')),
        ('Sans-Italic', ('liberationsans-italic.ttf', 'dejavusans.ttf')),
    ]
    for name, candidates in pairs:
        path = _find_font(*candidates)
        if not path:
            raise RuntimeError(f'Не знайдено шрифт для {name}: {candidates}')
        pdfmetrics.registerFont(TTFont(name, path))
    registerFontFamily('Serif', normal='Serif', bold='Serif-Bold',
                       italic='Serif-Italic', boldItalic='Serif-BoldItalic')
    registerFontFamily('Sans', normal='Sans', bold='Sans-Bold',
                       italic='Sans-Italic', boldItalic='Sans-Bold')


def make_styles():
    def st(name, fontName, fontSize, leading, alignment, textColor, hyph=None):
        s = ParagraphStyle(name, fontName=fontName, fontSize=fontSize,
                           leading=leading, alignment=alignment, textColor=textColor)
        if hyph:
            s.hyphenationLang = hyph   # працює, якщо встановлено pyphen
        return s

    ST['body_uk'] = st('body_uk', 'Serif', 9.6, 13.4, TA_JUSTIFY, INK, 'uk_UA')
    ST['body_en'] = st('body_en', 'Serif', 9.6, 13.4, TA_JUSTIFY, INK, 'en_US')
    ST['bodyBig_uk'] = st('bodyBig_uk', 'Serif', 10.3, 14.8, TA_JUSTIFY, INK, 'uk_UA')
    ST['bodyBig_en'] = st('bodyBig_en', 'Serif', 10.3, 14.8, TA_JUSTIFY, INK, 'en_US')
    ST['body'] = ST['body_en']
    ST['bodyBig'] = ST['bodyBig_en']
    ST['small'] = st('small', 'Serif', 8.7, 11.4, TA_JUSTIFY, INK, 'en_US')
    ST['small_l'] = st('small_l', 'Serif', 8.7, 11.4, TA_LEFT, INK)
    ST['brief_uk'] = st('brief_uk', 'Serif', 9.2, 12.4, TA_JUSTIFY, INK, 'uk_UA')
    ST['brief_en'] = st('brief_en', 'Serif', 9.2, 12.4, TA_JUSTIFY, INK, 'en_US')
    ST['brief'] = ST['brief_en']
    ST['caption'] = st('caption', 'Serif-Italic', 8.0, 10.6, TA_LEFT, GRAY)
    ST['digest'] = st('digest', 'Serif', 8.8, 11.6, TA_LEFT, INK)
    ST['quote'] = st('quote', 'Serif-Italic', 15.5, 21, TA_CENTER, INK)
    ST['numbig'] = st('numbig', 'Sans-Bold', 30, 33, TA_LEFT, INK)


def text_style(story, role='body'):
    base = 'bodyBig' if role == 'lead' else 'body'
    return ST.get(f'{base}_{story.get("lang", "en")}', ST[base])


# ---------------------------------------------------------- примітиви малювання
OVERFLOWS = []
DEBUG_ON = False


def _dbg(c, x, y, w, h):
    if DEBUG_ON and w > 2 and h > 2:
        c.saveState()
        c.setStrokeColor(HexColor('#ff00ff'))
        c.setLineWidth(0.5)
        c.rect(x, y - h, w, h)
        c.restoreState()


def make_par(text, style, w, max_h=5000):
    p = Paragraph(text, style)
    _, ph = p.wrap(w, max_h)
    if p.width > w + 1.0:
        OVERFLOWS.append((round(w, 1), round(p.width, 1), text[:70]))
    return p, ph


def draw_par(c, p, x, ytop):
    p.drawOn(c, x, ytop - p.height)


def trim(text, style, w, h):
    """Бінарний пошук найбільшого префікса тексту, що вміщується у висоту h."""
    words = (text or '').split()
    if not words or h < 8:
        return '', 0.0
    lo, hi, best, bh = 1, len(words), 0, 0.0
    while lo <= hi:
        mid = (lo + hi) // 2
        p, ph = make_par(' '.join(words[:mid]), style, w)
        if ph <= h - 1:
            best, bh = mid, ph
            lo = mid + 1
        else:
            hi = mid - 1
    if not best:
        return '', 0.0
    tail = ' …' if best < len(words) else ''
    return ' '.join(words[:best]) + tail, bh


def fit_rich(title_esc, body_plain, style, w, h):
    """Підбір <b>заголовок</b> + текст під висоту; повертає (html, height) або None."""
    words = (body_plain or '').split()
    lo, hi, best = 0, len(words), None
    while lo <= hi:
        mid = (lo + hi) // 2
        txt = f'<b>{title_esc}</b>' + (' ' + esc(' '.join(words[:mid])) if mid else '')
        p, ph = make_par(txt, style, w)
        if ph <= h - 1:
            best = (txt, ph)
            lo = mid + 1
        else:
            hi = mid - 1
    if best:
        return best
    tw = title_esc.split()
    lo, hi, best = 1, len(tw), None
    while lo <= hi:
        mid = (lo + hi) // 2
        txt = '<b>' + ' '.join(tw[:mid]) + '…</b>'
        p, ph = make_par(txt, style, w)
        if ph <= h - 1:
            best = (txt, ph)
            lo = mid + 1
        else:
            hi = mid - 1
    return best


def fit_headline(text, w, max_h, role):
    for sz in HEAD_SIZES[role]:
        stl = ParagraphStyle(f'h{sz}', fontName='Serif-Bold', fontSize=sz,
                             leading=sz * 1.05, textColor=INK)
        p, ph = make_par(esc(text), stl, w)
        if ph <= max_h:
            return p, ph
    sz = HEAD_SIZES[role][-1]
    stl = ParagraphStyle('hmin', fontName='Serif-Bold', fontSize=sz,
                         leading=sz * 1.05, textColor=INK)
    used, _ = trim(text, stl, w, max_h)
    if used:
        p, ph = make_par(used, stl, w)
        return p, ph
    p, ph = make_par(esc(text), stl, w)
    return p, ph


def _spaced(c, x, y, text, font, size, cs):
    """Текст з міжлітерним інтервалом. PDF-стан Tc «протікає» за межі
    BT/ET-блока, тому в кінці обовʼязково скидаємо charSpace в нуль."""
    t = c.beginText(x, y)
    t.setFont(font, size)
    if cs:
        t.setCharSpace(cs)
    t.textOut(text)
    if cs:
        t.setCharSpace(0)
    c.drawText(t)


def draw_kicker(c, text, x, y, color=None):
    """Кольоровий чіп рубрики: заливка кольором категорії, білий текст."""
    col = color or INK
    c.setFillColor(col)
    c.rect(x, y - 13.5, 15, 13.5, stroke=0, fill=1)
    _spaced(c, x + 21, y - 10.5, text, 'Sans-Bold', 7.6, 1.2)
    c.setFillColor(col)
    c.setLineWidth(2.2)
    c.line(x + 14, y - 6.8, x + 17, y - 6.8)
    c.setFillColor(INK)
    return 15


def draw_byline(c, st, x, y):
    hh = st['published'].astimezone(KYIV).strftime('%H:%M') if st['published'] else ''
    s = st['source'].upper() + (f' · {hh}' if hh else '')
    c.setFont('Sans', 7.2)
    c.setFillColor(GRAY)
    _spaced(c, x, y - 8, s, 'Sans', 7.2, 0.7)
    c.setFillColor(INK)
    return 12


def draw_img_block(c, st, x, y, w, h, ctx):
    """Фото з підписом; повертає зайняту висоту (0 — якщо фото немає).
    Якщо перше зображення матеріалу — заставка/логотип або не завантажилось,
    пробуємо наступні фото цього матеріалу; якщо придатного немає — блок
    просто не малюється, а слот заповнює текст чи фото іншого матеріалу."""
    if h < 56:
        return 0.0
    path = None
    url = None
    for cand in st['images']:
        if cand in ctx.used_urls:
            continue
        path = prep_image(cand, w / h)
        if path:
            url = cand
            break
    if not path or not url:
        return 0.0
    ctx.used_urls.add(url)
    c.drawImage(path, x, y - h, w, h)
    p, ph = make_par(esc(f'Фото: {st["source"]}'), ST['caption'], w)
    draw_par(c, p, x, y - h)
    return h + ph + 3


def section_label(c, text, x, y, w, size=15, compact=False, color=None):
    """Кольорова рубрика: жирна лінія кольором + назва кольором."""
    col = color or INK
    c.setStrokeColor(col)
    c.setFillColor(col)
    c.setLineWidth(2.2 if not compact else 1.6)
    c.line(x, y - 2, x + w, y - 2)
    _spaced(c, x, y - 2 - 5 - size, text.upper(), 'Serif-Bold', size,
            1.6 if not compact else 1.0)
    c.setFillColor(INK)
    return 9 + size + (6 if not compact else 3)


def color_chip(c, text, x, y, color, size=7.6, pad=5.0):
    """Заливний чіп з білим текстом — для блоків «КОРОТКО», дайджесту тощо."""
    tw = stringWidth(text.upper(), 'Sans-Bold', size) + 1.1 * max(0, len(text) - 1)
    hgt = size + 2 * pad * 0.62
    c.setFillColor(color)
    c.rect(x, y - hgt, tw + 2 * pad, hgt, stroke=0, fill=1)
    c.setFillColor(PAPER)
    _spaced(c, x + pad, y - hgt + pad * 0.58, text.upper(), 'Sans-Bold', size, 1.1)
    c.setFillColor(INK)
    return tw + 2 * pad, hgt


def draw_stamp(c, x, y, w, h):
    hh = min(h, 44)
    c.setStrokeColor(INK)
    c.setLineWidth(0.6)
    c.rect(x, y - hh, w, hh)
    c.setFillColor(GRAY)
    _spaced(c, x + 6, y - hh / 2 - 2.5, 'IBONARIUM PRESS · АВТОМАТИЧНЕ ВИДАННЯ', 'Sans', 6.8, 1.5)
    c.setFillColor(INK)
    return hh


def fill_more(c, x, y, w, h, ctx, max_items=None, color=None):
    """Хвіст слота: рубрика «також» з коротких новин. Ліміт залежить від
    висоти, що лишилась, — високі слоти не лишають порожнечі внизу."""
    if max_items is None:
        max_items = max(3, int(h / 26))
    used = 0.0
    c.setStrokeColor(color or INK)
    c.setLineWidth(0.5)
    c.line(x, y - 3, x + w, y - 3)
    used += 8
    _spaced(c, x, y - used - 6, 'ТАКОЖ:', 'Sans-Bold', 6.8, 1.2)
    used += 11
    for _ in range(max_items):
        if h - used < 20:
            break
        b = ctx.brief()
        if not b:
            break
        got = fit_rich('• ' + esc(clean_title(b['title'])), '', ST['small_l'], w, h - used)
        if not got:
            break
        txt, ph = got
        p, _ = make_par(txt, ST['small_l'], w)
        draw_par(c, p, x, y - used)
        used += ph + 5
    return used


def photo_fill(c, x, y, w, h, ctx, label='ФОТО ДНЯ', color=None):
    """Універсальний заповнювач слотів без матеріалу: спершу фото дня,
    потім короткі новини, знову фото — жодних пустот у сітці."""
    _dbg(c, x, y, w, h)
    used = 0.0
    used += color_chip(c, label, x, y, color or HexColor('#37465B'))[1] + 7
    while h - used > 104:
        st = ctx.photo_story()          # матеріал із невикористаним фото
        if st is None:
            break
        ih = min(h - used - 14, 148, w * 0.72)
        got = draw_img_block(c, st, x, y - used, w, ih, ctx)
        if not got:
            continue                    # фото не завантажилося — наступний
        used += got + 6
    if h - used > 50:
        used += briefs_block(c, None, x, y - used, w, h - used, ctx)
    if h - used > 104:                  # брифів не лишилось — ще одне фото
        st = ctx.photo_story()
        if st is not None:
            ih = h - used - 14
            got = draw_img_block(c, st, x, y - used, w, ih, ctx)
            if got:
                used += got
    return used


def story_slot(c, st, x, y, w, h, role='mid', img='auto', ctx=None, color=None):
    """Матеріал у прямокутнику: кікер, заголовок, біллайн, фото, текст, «також»."""
    _dbg(c, x, y, w, h)
    if st is None:
        return photo_fill(c, x, y, w, h, ctx)
    col = color or cat_color(st['category'])
    used = 0.0
    if role in ('lead', 'big', 'mid'):
        used += draw_kicker(c, CAT_LABEL[st['category']], x, y - used, col)
    hp, hph = fit_headline(st['title'], w, HEAD_MAXH[role], role)
    draw_par(c, hp, x, y - used)
    used += hph + 5
    used += draw_byline(c, st, x, y - used) + 3
    has_img = (img == 'top') or (img == 'auto' and role != 'small')
    if has_img and st['images']:
        frac = {'lead': 0.44, 'big': 0.46, 'mid': 0.42, 'small': 0.0}[role]
        ih = min(h * frac, w * 0.75)
        got = draw_img_block(c, st, x, y - used, w, ih, ctx)
        if got:
            used += got + 6
    if img == 'bottom' and st['images'] and h - used > 130:
        ih = min(h - used - 16, w * 0.55)
        got = draw_img_block(c, st, x, y - used, w, ih, ctx)
        if got:
            used += got + 6
    rem = h - used - 2
    if rem > 18:
        text = st['summary'] or st['title']
        style = text_style(st, role)
        used_t, _ = trim(text, style, w, rem)
        if used_t:
            p, ph = make_par(used_t, style, w)
            draw_par(c, p, x, y - used)
            used += ph + 2
    leftover = h - used
    if leftover > 40 and ctx:
        used += fill_more(c, x, y - used, w, leftover, ctx, color=col)
    return used


def briefs_block(c, label, x, y, w, h, ctx, items_cap=None, color=None):
    """Колонка коротких новин: заповнюємо всю висоту, ліміт залежить від h.
    З підписом малюємо світлу кольорову підкладку й чіп рубрики."""
    _dbg(c, x, y, w, h)
    if items_cap is None:
        items_cap = max(6, int(h / 24))
    used = 0.0
    col = color or INK
    if label:
        c.setFillColor(tint(col, 0.12))
        c.rect(x - 4, y - h, w + 8, h, stroke=0, fill=1)
        c.setFillColor(col)
        c.rect(x - 4, y - h, 2.6, h, stroke=0, fill=1)
        c.setFillColor(INK)
        used += color_chip(c, label, x + 2, y, col)[1] + 8
    n = 0
    while n < items_cap:
        rem = h - used
        if rem < 26:
            break
        b = ctx.brief() if ctx else None
        if not b:
            break
        bst = ST.get(f'brief_{b.get("lang", "en")}', ST['brief'])
        body = first_sentence(b['summary'], 170)
        # без анотації — лишається лише заголовок (раніше він дублювався
        # і жирним рядком, і «тілом» короткої новини)
        got = fit_rich(esc(clean_title(b['title'])), body, bst, w, rem - 6)
        if not got:
            break
        txt, ph = got
        p, _ = make_par(txt, bst, w)
        draw_par(c, p, x, y - used)
        used += ph + 4
        n += 1
        if rem - ph > 16:
            c.setStrokeColor(tint(col, 0.45))
            c.setLineWidth(0.4)
            c.line(x, y - used - 2, x + w, y - used - 2)
            used += 8
    if n == 0:
        used += draw_stamp(c, x, y, w, h)
    return used


def quote_block(c, x, y, w, h, ctx, color=None):
    _dbg(c, x, y, w, h)
    if not ctx.quote:
        return photo_fill(c, x, y, w, h, ctx, label='ФОТО ДНЯ', color=color)
    col = color or HexColor(CAT_COLOR['culture'])
    used_t, _ = trim(ctx.quote['text'], ST['quote'], w, h - 36)
    if not used_t:
        return photo_fill(c, x, y, w, h, ctx, label='ФОТО ДНЯ', color=color)
    c.setFillColor(tint(col, 0.12))
    c.rect(x - 4, y - h, w + 8, h, stroke=0, fill=1)
    c.setStrokeColor(col)
    c.setLineWidth(1.6)
    c.line(x, y - 2, x + w, y - 2)
    c.setFillColor(col)
    c.rect(x - 4, y - h, 2.6, h, stroke=0, fill=1)
    c.setFillColor(INK)
    p, ph = make_par('«' + esc(used_t) + '»', ST['quote'], w)
    draw_par(c, p, x, y - 16)
    c.setFont('Sans', 7.2)
    c.setFillColor(col)
    c.drawRightString(x + w, y - 16 - ph - 13, '— ' + ctx.quote['source'].upper() + ' · IBONARIUM PRESS')
    c.setFillColor(INK)
    c.setLineWidth(0.8)
    c.setStrokeColor(col)
    c.line(x, y - h + 5, x + w, y - h + 5)
    return h


def number_block(c, x, y, w, h, ctx, color=None):
    _dbg(c, x, y, w, h)
    if not ctx.number:
        return photo_fill(c, x, y, w, h, ctx, label='ФОТО ДНЯ', color=color)
    col = color or HexColor(CAT_COLOR['economy'])
    c.setFillColor(tint(col, 0.12))
    c.rect(x - 4, y - h, w + 8, h, stroke=0, fill=1)
    c.setFillColor(col)
    c.rect(x - 4, y - h, 2.6, h, stroke=0, fill=1)
    c.setFillColor(INK)
    used = color_chip(c, 'ЦИФРА ДНЯ', x + 2, y, col)[1] + 8
    p, ph = make_par(esc(ctx.number['num']), ST['numbig'], w)
    c.setFillColor(col)
    draw_par(c, p, x, y - used)
    c.setFillColor(INK)
    used += ph + 4
    lab = ctx.number['label'] + f'  ({ctx.number["source"]})'
    used_t, _ = trim(lab, ST['small'], w, h - used - 6)
    if used_t:
        p, ph = make_par(used_t, ST['small'], w)
        draw_par(c, p, x, y - used)
        used += ph
    if h - used > 4:
        c.setStrokeColor(col)
        c.setLineWidth(0.8)
        c.line(x, y - h + 4, x + w, y - h + 4)
    return used


def photo_card(c, st, x, y, w, h, ctx):
    """Велике фото з підписом-заголовком."""
    _dbg(c, x, y, w, h)
    if st is None:
        return photo_fill(c, x, y, w, h, ctx)
    img_h = h - 30
    got = draw_img_block(c, st, x, y, w, img_h, ctx)
    if not got:
        return story_slot(c, st, x, y, w, h, role='small', img='none', ctx=ctx)
    used = got
    rem = h - used
    if rem > 14:
        stl = ParagraphStyle('cpt', fontName='Serif-Bold', fontSize=9.4, leading=11.8, textColor=INK)
        used_t, _ = trim(st['title'], stl, w, rem)
        if used_t:
            p, ph = make_par(used_t, stl, w)
            draw_par(c, p, x, y - used)
            used += ph
    return used


# гарантована квота записів у дайджесті для вузьких спеціалізованих рубрик
# (SPECIAL_CATS оголошено нижче, перед версткою сторінок)
MIN_SPECIAL_Q = 2


def digest_block(c, x, y, w, h, ctx, cols=3):
    """Індекс випуску: УСІ рубрики номера — кожна з 16 категорій представлена
    своїм чіпом-заголовком (включно з вузькими спеціалізованими, як-от
    «КНИЖКОВИЙ РИНОК», який раніше відсікався в кінці). Щоб усе вмістилося,
    великі рубрики отримують квоту записів: блок спершу обмірюється з щедрою
    квотою, і якщо не вміщується — квота зменшується (рубрика «зменшується»,
    але її заголовок лишається завжди); вузькі спеціалізовані рубрики мають
    гарантований мінімум записів, щоб книжкова тема була помітна щодня."""
    _dbg(c, x, y, w, h)
    cats_present = [cat for cat in CATS if ctx.counts.get(cat)]
    col_w = (w - (cols - 1) * GUT) / cols
    positions = [(x + i * (col_w + GUT), col_w) for i in range(cols)]

    def entry_html(s, cat):
        hhmm = s['published'].astimezone(KYIV).strftime('%H:%M') if s['published'] else '--:--'
        return (f'<font color="#6f6a60">{hhmm}</font>  <b>{esc(s["title"])}</b>'
                f' <font color="#6f6a60">· {esc(s["source"])}</font>')

    def entry_h(cat, s):
        p, ph = make_par(entry_html(s, cat), ST['digest'], col_w)
        return ph + 3.5

    def quota_fn(q):
        # спеціалізовані рубрики (європолітика, кібератаки, ШІ, книжковий
        # ринок) не обрізаються нижче гарантованого мінімуму
        return lambda cat: max(q, MIN_SPECIAL_Q) if cat in SPECIAL_CATS else q

    def build_segs(qfun):
        segs, heights, total = [], [], 0.0
        for cat in cats_present:
            segs.append(('h', cat, CAT_LABEL[cat]))
            heights.append(23.0)
            total += 23.0
            for s in ctx.queues[cat][:qfun(cat)]:
                eh = entry_h(cat, s)
                segs.append(('i', cat, s))
                heights.append(eh)
                total += eh
        return segs, heights, total

    # ємність трьох колонок із запасом на відступи
    budget = cols * (h - 8)
    segs = heights = None
    for q in (6, 5, 4, 3, 2, 1):
        segs, heights, total = build_segs(quota_fn(q))
        if total <= budget:
            break
    # попередній обмір: збалансувати колонки
    # ціль на колонку: баланс за обсягом, але не більший за фізичну висоту
    per_col = min(total / cols, h - 8)
    targets = [min(per_col * (i + 1), total) for i in range(cols)]
    ci = 0
    acc = 0.0
    cy = y
    for seg_idx, (kind, cat, val) in enumerate(segs):
        if ci >= cols:
            break
        hh = heights[seg_idx]
        if acc + hh > targets[ci] + 14 and ci < cols - 1 and acc > 0:
            ci += 1
            cy = y
        cx, cw = positions[ci]
        if cy - hh < y - h + 4:
            # колонка фізично заповнена — переходимо в наступну
            if ci >= cols - 1:
                continue
            ci += 1
            cy = y
            cx, cw = positions[ci]
            if cy - hh < y - h + 4:
                continue
        if kind == 'h':
            if cy - 92 < y - h + 4:
                if ci < cols - 1:
                    # рубрика не повинна висіти самотньо внизу колонки
                    ci += 1
                    cy = y
                    cx, cw = positions[ci]
                elif cy - 58 >= y - h + 4:
                    pass  # в останній колонці чіп рубрики все одно з'явиться
                else:
                    # місця немає навіть на чіп — пропустити
                    continue
            _, chh = color_chip(c, val, cx, cy, cat_color(cat), size=8.2)
            cy -= chh + 6
        else:
            p, ph = make_par(entry_html(val, cat), ST['digest'], cw)
            draw_par(c, p, cx, cy)
            cy -= ph + 3.5
        acc += hh
    if acc == 0:
        draw_stamp(c, x, y, w, h)


def imprint_box(c, x, y, w, h, date_d, number, ctx):
    _dbg(c, x, y, w, h)
    c.setStrokeColor(INK)
    c.setLineWidth(0.8)
    c.rect(x, y - h, w, h)
    c.setFont('Serif-Bold', 10.5)
    c.drawString(x + 10, y - 18, 'ПРО ЦЕЙ ВИПУСК')
    srcs = ', '.join(ctx.sources_sample[:7])
    txt = (f'Випуск № {number:03d} згенеровано автоматично, {fmt_date_uk(date_d)}. '
           f'Матеріали зібрано з відкритих RSS-джерел: {srcs} '
           'та інших. Повні тексти — за посиланнями на першоджерела на сайті видання. '
           'IBONARIUM PRESS — щоденна газета, яку збирає і верстає машина.')
    stl = ParagraphStyle('im', fontName='Serif', fontSize=8.6, leading=11.6, textColor=INK)
    used_t, _ = trim(txt, stl, w - 20, h - 34)
    if used_t:
        p, _ = make_par(used_t, stl, w - 20)
        draw_par(c, p, x + 10, y - 26)


# ---------------------------------------------------------- щоденні колонки
# «Дановий пульт» стор. 4: чорна панель із чотирма живими колонками —
# космічна погода · АПЛ · кібератаки · ШІ. Контрастний блок у друкованій
# сітці: заливка чорнилом, кольорові планки рубрик, компактні дані.
PANEL_TXT = HexColor('#F4F1E7')     # текст на чорній панелі
PANEL_MUT = HexColor('#B3AC9C')     # приглушений текст
PANEL_LN = HexColor('#4A453A')      # лінії на панелі


def _seg_head(c, x, y, w, title, source, color):
    """Шапка сегмента: кольорова планка рубрики, назва колонки, джерело."""
    c.setFillColor(color)
    c.rect(x, y - 4, w, 4, stroke=0, fill=1)
    c.setFillColor(PANEL_TXT)
    _spaced(c, x, y - 18, title.upper(), 'Sans-Bold', 8.0, 1.0)
    c.setFillColor(PANEL_MUT)
    c.setFont('Sans', 5.6)
    c.drawRightString(x + w, y - 16.4, source.upper())
    c.setStrokeColor(PANEL_LN)
    c.setLineWidth(0.5)
    c.line(x, y - 24, x + w, y - 24)
    return 27


def _seg_bignum(c, x, y, w, num, cap):
    """Велике число з підписом — візуальний якір сегмента."""
    c.setFillColor(PANEL_TXT)
    c.setFont('Serif-Bold', 14.5)
    c.drawString(x, y - 14, num)
    nw = stringWidth(num, 'Serif-Bold', 14.5)
    c.setFillColor(PANEL_MUT)
    c.setFont('Sans', 6.2)
    c.drawString(x + nw + 5, y - 12.6, cap)
    return 19


def _seg_kv(c, x, y, w, h, kvs):
    """Компактні рядки «показник — значення» (космічна погода)."""
    yy = y
    for k, v in kvs:
        if yy - 13.5 < y - h:
            break
        c.setFillColor(PANEL_MUT)
        c.setFont('Sans', 6.3)
        c.drawString(x, yy - 9.2, k.upper())
        c.setFillColor(PANEL_TXT)
        c.setFont('Sans-Bold', 7.7)
        c.drawRightString(x + w, yy - 9.8, v)
        c.setStrokeColor(PANEL_LN)
        c.setLineWidth(0.4)
        c.line(x, yy - 12.6, x + w, yy - 12.6)
        yy -= 14.5
    return y - yy


def _seg_items(c, x, y, w, h, items, color):
    """Список перекладених заголовків колонки (вміщується скільки є місця)."""
    stl = ParagraphStyle('panelitem', fontName='Sans', fontSize=6.9,
                         leading=8.8, textColor=PANEL_TXT)
    yy = y
    for it in items:
        rem = yy - (y - h)
        if rem < 20:
            break
        got = fit_rich(f'<font color="{color}">•</font> ' + esc(it['t']),
                       '', stl, w, rem)
        if not got:
            break
        txt, ph = got
        p, _ = make_par(txt, stl, w)
        draw_par(c, p, x, yy)
        yy -= ph + 3
        if yy - (y - h) > 4:
            c.setStrokeColor(PANEL_LN)
            c.setLineWidth(0.4)
            c.line(x, yy - 1.5, x + w, yy - 1.5)
            yy -= 6
    return y - yy


def _seg_note(c, x, y, w, h, text):
    """Курсивний рядок-примітка внизу сегмента (щоб не лишалось пустоти)."""
    if not text or h < 22:
        return
    stl = ParagraphStyle('panelnote', fontName='Sans-Italic', fontSize=6.4,
                         leading=8.2, textColor=PANEL_MUT)
    used_t, _ = trim(text, stl, w, h)
    if used_t:
        p, _ = make_par(used_t, stl, w)
        draw_par(c, p, x, y)


def _seg_table(c, x, y, w, h, rows):
    """Міні-таблиця АПЛ (топ-5): команда — ігри — очки."""
    c.setFillColor(PANEL_MUT)
    c.setFont('Sans', 5.8)
    c.drawString(x, y - 7, 'КОМАНДА')
    c.drawRightString(x + w - 12, y - 7, 'І')
    c.drawRightString(x + w, y - 7, 'О')
    yy = y - 10
    for r in rows:
        if yy - 13.5 < y - h:
            break
        c.setFillColor(PANEL_MUT)
        c.setFont('Sans', 6.6)
        c.drawString(x, yy - 9, str(r['rank']))
        name = r['team']
        while stringWidth(name, 'Serif', 8.6) > w - 46 and len(name) > 4:
            name = name[:-2].rstrip() + '…'
        c.setFillColor(PANEL_TXT)
        c.setFont('Serif', 8.6)
        c.drawString(x + 10, yy - 9.6, name)
        c.setFont('Sans', 6.6)
        c.setFillColor(PANEL_MUT)
        c.drawRightString(x + w - 12, yy - 9, str(r['played']))
        c.setFillColor(PANEL_TXT)
        c.setFont('Sans-Bold', 7.4)
        c.drawRightString(x + w, yy - 9, str(r['pts']))
        c.setStrokeColor(PANEL_LN)
        c.setLineWidth(0.4)
        c.line(x, yy - 12.4, x + w, yy - 12.4)
        yy -= 14
    return y - yy


def daily_strip(c, x, y, w, h, sw, epl_data, cyber, ai):
    """Нижня смуга стор. 4 — «дановий пульт»: чорна панель із чотирма
    живими колонками. Кожна з кольоровою планкою своєї рубрики."""
    c.setFillColor(INK)
    c.rect(x, y - h, w, h, stroke=0, fill=1)
    c.setStrokeColor(INK)
    c.setLineWidth(1.0)
    c.rect(x, y - h, w, h)
    seg_w = w / 4.0
    for i in range(1, 4):
        c.setStrokeColor(PANEL_LN)
        c.setLineWidth(0.6)
        c.line(x + i * seg_w, y - 6, x + i * seg_w, y - h + 6)

    # 1) космічна погода (живі дані NOAA SWPC)
    sx = x + 10
    swd = seg_w - 20
    used = _seg_head(c, sx, y, swd, 'Космічна погода', 'NOAA SWPC',
                     HexColor(CAT_COLOR['tech']))
    stats = sw.get('stats') or []
    if stats:
        kp = next((v for k, v in stats if k == 'KP ЗАРАЗ'), '—')
        kpmax = next((v for k, v in stats if k == 'KP MAX 24Г'), kp)
        used += _seg_bignum(c, sx, y - used, swd, f'Kp {kp}',
                            f'макс {kpmax} за добу')
        rest = [kv for kv in stats if kv[0] not in ('KP ЗАРАЗ', 'KP MAX 24Г')]
        used += _seg_kv(c, sx, y - used - 3, swd, h - used - 10, rest)
        used += 3
        _seg_note(c, sx, y - used, swd, h - used - 6, sw.get('conclusion'))
    else:
        _seg_note(c, sx, y - used, swd, h - used - 8,
                  'Дані NOAA SWPC — тимчасово недоступні. Свіжі дані: swpc.noaa.gov.')

    # 2) АПЛ (таблиця ESPN + свіжа новина)
    ax = x + seg_w + 10
    awd = seg_w - 20
    used = _seg_head(c, ax, y, awd, 'АПЛ', 'ESPN',
                     HexColor(CAT_COLOR['sport']))
    rows = (epl_data.get('table') or [])[:5]
    if rows:
        used += _seg_table(c, ax, y - used, awd, h - used - 8, rows)
        used += 4
        _seg_items(c, ax, y - used, awd, h - used - 6,
                   (epl_data.get('news') or [])[:2], CAT_COLOR['sport'])
    else:
        _seg_note(c, ax, y - used, awd, h - used - 8,
                  'Таблиця ESPN — тимчасово недоступна; турнір: '
                  + (epl_data.get('season') or '2026/27'))

    # 3) кібератаки (моніторинг security-RSS)
    kx = x + 2 * seg_w + 10
    kwd = seg_w - 20
    used = _seg_head(c, kx, y, kwd, 'Кібератаки', 'SECURITY RSS',
                     HexColor(CAT_COLOR['cyber']))
    n24 = (cyber.get('count24') or 0) if cyber.get('ok') else 0
    used += _seg_bignum(c, kx, y - used, kwd, str(n24),
                        'матеріалів за 24 год' if n24 else 'моніторинг активний')
    used += _seg_items(c, kx, y - used - 2, kwd, h - used - 8,
                       (cyber.get('items') or [])[:3], CAT_COLOR['cyber'])
    _seg_note(c, kx, y - used - 2, kwd, h - used - 8, cyber.get('note'))

    # 4) ШІ — штучний інтелект (моніторинг ai-RSS)
    ix = x + 3 * seg_w + 10
    iwd = seg_w - 20
    used = _seg_head(c, ix, y, iwd, 'ШІ · Індустрія', 'AI RSS',
                     HexColor(CAT_COLOR['ai']))
    n24a = (ai.get('count24') or 0) if ai.get('ok') else 0
    used += _seg_bignum(c, ix, y - used, iwd, str(n24a),
                        'новин за 24 год' if n24a else 'моніторинг активний')
    used += _seg_items(c, ix, y - used - 2, iwd, h - used - 8,
                       (ai.get('items') or [])[:3], CAT_COLOR['ai'])
    _seg_note(c, ix, y - used - 2, iwd, h - used - 8, ai.get('note'))


# ---------------------------------------------------------- колонтитули, шапка
def letterspaced_center(c, text, font, size, y, cs):
    w = stringWidth(text, font, size) + cs * max(0, len(text) - 1)
    _spaced(c, (PW - w) / 2, y, text, font, size, cs)


def page_furniture(c, date_d, num_label, section, page_no, accent=None):
    c.setFillColor(INK)
    c.setFont('Sans-Bold', 7.6)
    c.drawString(M, PH - 22, num_label)
    letterspaced_center(c, fmt_date_upper(date_d), 'Sans', 7.4, PH - 22.5, 1.3)
    c.setFont('Sans-Bold', 7.6)
    c.drawRightString(PW - M, PH - 22, f'{section}  |  {page_no}')
    c.setLineWidth(0.9)
    c.line(M, PH - 30, PW - M, PH - 30)
    if accent:
        # короткий кольоровий акцент поверх лінії колонтитула
        c.setStrokeColor(accent)
        c.setLineWidth(2.6)
        c.line(M, PH - 30, M + 150, PH - 30)
        c.setFillColor(INK)
    c.setLineWidth(0.6)
    c.line(M, 40, PW - M, 40)
    c.setFont('Sans', 7.0)
    c.setFillColor(GRAY)
    c.drawString(M, 28, 'IBONARIUM PRESS · ЩОДЕННА АВТОМАТИЧНА ГАЗЕТА')
    c.drawRightString(PW - M, 28, f'{num_label} · СТОР. {page_no}/4')
    c.setFillColor(INK)


def draw_masthead(c):
    ytop = PH - OT
    c.setFillColor(INK)
    txt = 'IBONARIUM PRESS'
    cs = 3.0
    w = stringWidth(txt, 'Serif-Bold', 54) + cs * (len(txt) - 1)
    _spaced(c, (PW - w) / 2, ytop - 58, txt, 'Serif-Bold', 54, cs)
    sub = f'ЩОДЕННА ГАЗЕТА · АВТОМАТИЧНИЙ ВИПУСК · {len(CATS)} РУБРИК'
    cs2 = 3.4
    w2 = stringWidth(sub, 'Serif', 9) + cs2 * (len(sub) - 1)
    _spaced(c, (PW - w2) / 2, ytop - 76, sub, 'Serif', 9, cs2)
    c.setLineWidth(2.2)
    c.line(M, ytop - 84, PW - M, ytop - 84)
    c.setLineWidth(0.6)
    c.line(M, ytop - 89, PW - M, ytop - 89)
    # кольорова стрічка рубрик під логотипом — візитівка нового дизайну
    seg = (PW - 2 * M) / len(CATS)
    for i, cat in enumerate(CATS):
        c.setFillColor(cat_color(cat))
        c.rect(M + i * seg, ytop - 99, seg, 5, stroke=0, fill=1)
    c.setFillColor(INK)
    return 108


def section_title(c, text, ytop, accent=None):
    c.setStrokeColor(INK)
    c.setLineWidth(2.6)
    c.line(M, ytop - 4, PW - M, ytop - 4)
    if accent:
        c.setStrokeColor(accent)
        c.setLineWidth(2.6)
        c.line(M, ytop - 4, M + 210, ytop - 4)
        c.setFillColor(INK)
    c.setFillColor(INK)
    # авто-підбір кегля: довгий заголовок дня (наприклад «ЄВРОПЕЙСЬКА
    # ПОЛІТИКА · КІБЕРБЕЗПЕКА · ШІ · КНИЖКОВИЙ РИНОК») мусить вміститися
    # у смугу целиком, а не обрізатися на «… · КНИ»
    txt = text.upper()
    avail = PW - 2 * M - 8
    size, cs = 19.0, 2.2
    while size > 13.0:
        if stringWidth(txt, 'Serif-Bold', size) + cs * (len(txt) - 1) <= avail:
            break
        size -= 0.5
        cs = max(1.0, cs * 0.96)
    _spaced(c, M, ytop - 30, txt, 'Serif-Bold', size, cs)
    c.setLineWidth(0.6)
    c.line(M, ytop - 44, PW - M, ytop - 44)
    return 56


# ---------------------------------------------------------- обкладинка дня
COVER_H = 236.0          # висота обкладинки на смузі 1 (pt)
COVER_SCALE = 2.0        # рендер у 2× для чіткості

# Джерела, чиї фото марковані логотипом видавця: на обкладинку-мозаїку не
# беремо (фото цих джерел у матеріалах номери друкуються як раніше, з
# підписом «Фото: …»).
COVER_EXCLUDE_SOURCES = {'Суспільне'}


def _cover_palettes(rng):
    """Палітра дня: 4 кольори з рубрик + папір і чорнило."""
    keys = rng.sample(CATS, 4)
    return [CAT_COLOR[k] for k in keys]


def _hx(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def _halftone(d, box, color, rng, step=9, r0=1.2, r1=3.4):
    """Півтонове поле точок (щільність зростає вглиб блоку)."""
    x0, y0, x1, y1 = box
    n_rows = max(1, (y1 - y0) // step)
    for iy in range(int(n_rows)):
        t = iy / max(1, n_rows - 1)
        r = r0 + (r1 - r0) * t
        for ix in range(int((x1 - x0) // step) + 1):
            cx = x0 + ix * step + (step // 2 if iy % 2 else 0)
            cy = y0 + iy * step
            if cx > x1:
                break
            if rng.random() < 0.94:
                d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=color)


def _cover_badge(d, W, H, m, S, number, date_d):
    """Бейдж випуску в куті обкладинки (спільний для мозаїки й генеративки).
    Ширину бокса виводимо з фактичної ширини тексту (d.textlength), тому
    «ВИПУСК № NNN» за будь-якого номера й шрифту лишається всередині рамки;
    якщо бейдж ширший за обкладинку — кегль обережно зменшується."""
    fpath = _find_font('liberationsans-bold.ttf', 'dejavusans-bold.ttf')
    big = f'ВИПУСК № {number:03d}'
    small = date_d.strftime('%d.%m.%Y').upper() + ' · КИЇВ · ЩОДЕННА'
    pad = int(14 * S)                       # внутрішні поля тексту
    size_big = max(10, int(30 * S))
    size_sm = max(8, int(13 * S))
    bw_needed = int(250 * S)                # базова ширина (сумісна зі старою)
    f_big = f_sm = None
    for _ in range(6):
        f_big = (ImageFont.truetype(fpath, size_big) if fpath
                 else ImageFont.load_default())
        f_sm = (ImageFont.truetype(fpath, size_sm) if fpath
                else ImageFont.load_default())
        bw_needed = int(max(d.textlength(big, font=f_big),
                            d.textlength(small, font=f_sm))) + 2 * pad
        if bw_needed <= W - 2 * m:          # бейдж вміщується в обкладинку
            break
        size_big = max(10, int(size_big * 0.85))
        size_sm = max(8, int(size_sm * 0.85))
    bh_ = int(64 * S)
    bx1, by1 = max(m, W - m - bw_needed), H - m - bh_
    d.rectangle((bx1 - int(4 * S), by1 - int(4 * S), W - m + int(4 * S), H - m + int(4 * S)),
                outline=(249, 246, 238), width=max(2, int(1.6 * S)))
    d.rectangle((bx1, by1, W - m, H - m), fill=(24, 21, 17))
    d.text((bx1 + pad, by1 + int(7 * S)), big, font=f_big, fill=(249, 246, 238))
    d.text((bx1 + pad, by1 + int(44 * S)), small, font=f_sm, fill=(236, 233, 225))


# ── арт-фільтри обкладинки ─────────────────────────────────────────────
# Кожен день детерміновано (зерно — дата випуску) отримує 1–2 ефекти поверх
# мозаїки: глітчі, полоси, сканлайни, ризограф, зміщений друк, газетний
# растр, піксельне дроблення, вертикальні розтяжки, сітка модернізму,
# діагональні площини, зерно. Обкладинка щодня має власний «характер»,
# а бейдж випуску малюється поверх фільтрів і завжди читається.
COVER_INK = (24, 21, 17)
COVER_PAPER = (249, 246, 238)


def _fx_glitch(canvas, rng, colors, S):
    """Глітч: горизонтальні зрізи-зсуви + розсинхрон RGB-каналів + блоки шуму."""
    W, H = canvas.size
    for _ in range(rng.randint(6, 14)):
        band = rng.randint(int(H * 0.02), int(H * 0.09))
        y = rng.randint(0, H - band)
        dx = rng.randint(int(W * 0.01), int(W * 0.10)) * rng.choice((1, -1))
        canvas.paste(canvas.crop((0, y, W, y + band)), (dx, y))
    r, g, b = canvas.split()
    off = rng.randint(int(W * 0.004), int(W * 0.016))
    canvas = Image.merge('RGB', (
        r.transform(canvas.size, Image.AFFINE, (1, 0, off, 0, 1, 0)),
        g,
        b.transform(canvas.size, Image.AFFINE, (1, 0, -off, 0, 1, 0))))
    d = ImageDraw.Draw(canvas)
    for _ in range(rng.randint(3, 7)):
        bw = rng.randint(int(W * 0.02), int(W * 0.08))
        bh = rng.randint(2, max(3, int(6 * S)))
        x, y = rng.randint(0, W - bw), rng.randint(0, H - bh)
        d.rectangle((x, y, x + bw, y + bh),
                    fill=rng.choice((COVER_INK, COVER_PAPER,
                                     _hx(rng.choice(colors)))))
    return canvas


def _fx_scanlines(canvas, rng, colors, S):
    """CRT-сканлайни: темні горизонтальні лінії + вертикальний зсув каналу."""
    W, H = canvas.size
    step = rng.choice((3, 4, 5))
    dark = Image.new('RGB', (W, H), (0, 0, 0))
    mask = Image.new('L', (W, H), 0)
    dm = ImageDraw.Draw(mask)
    alpha = rng.randint(60, 110)
    for y in range(rng.randint(0, step), H, step):
        dm.line((0, y, W, y), fill=alpha)
    canvas = Image.composite(dark, canvas, mask)
    r, g, b = canvas.split()
    off = rng.randint(1, max(2, int(3 * S)))
    canvas = Image.merge('RGB', (
        r, g,
        b.transform(canvas.size, Image.AFFINE, (1, 0, 0, 0, 1, off))))
    return canvas


def _fx_bars(canvas, rng, colors, S):
    """Полоси: конструктивістські вертикальні/горизонтальні смуги."""
    W, H = canvas.size
    d = ImageDraw.Draw(canvas)
    accent = _hx(rng.choice(colors))
    vertical = rng.random() < 0.6
    for _ in range(rng.randint(3, 6)):
        col = rng.choice((COVER_INK, accent, COVER_PAPER, _hx(rng.choice(colors))))
        if vertical:
            bw = rng.randint(int(W * 0.02), int(W * 0.12))
            x = rng.randint(0, W - bw)
            d.rectangle((x, 0, x + bw, H), fill=col)
        else:
            bh = rng.randint(int(H * 0.04), int(H * 0.16))
            y = rng.randint(0, H - bh)
            d.rectangle((0, y, W, y + bh), fill=col)
    return canvas


def _fx_poster(canvas, rng, colors, S):
    """Ризограф: плакатна постеризація + кольорова підмішка рубрики."""
    W, H = canvas.size
    canvas = ImageOps.posterize(canvas, rng.choice((3, 4)))
    accent = _hx(rng.choice(colors))
    canvas = Image.blend(canvas, Image.new('RGB', (W, H), accent),
                         rng.uniform(0.10, 0.20))
    return ImageEnhance.Contrast(canvas).enhance(1.12)


def _fx_offset(canvas, rng, colors, S):
    """Зміщений друк: два монохромні шари у кольорах рубрик зі зсувом."""
    W, H = canvas.size
    g = ImageOps.grayscale(canvas)
    c1, c2 = _hx(rng.choice(colors)), _hx(rng.choice(colors))
    dx = rng.randint(int(W * 0.006), int(W * 0.02)) * rng.choice((1, -1))
    dy = rng.randint(int(H * 0.004), int(H * 0.012)) * rng.choice((1, -1))
    m = ImageOps.invert(g)
    m1 = m.transform((W, H), Image.AFFINE, (1, 0, dx, 0, 1, dy))
    m2 = m.transform((W, H), Image.AFFINE, (1, 0, -dx, 0, 1, -dy))
    out = Image.new('RGB', (W, H), COVER_PAPER)
    out = Image.composite(Image.new('RGB', (W, H), c1), out, m1)
    out = Image.composite(Image.new('RGB', (W, H), c2), out, m2)
    # змішуємо з оригіналом: ефект «зміщеної форми», але фото лишаються читабельними
    return Image.blend(canvas, out, rng.uniform(0.55, 0.75))


def _fx_halftone(canvas, rng, colors, S):
    """Газетний растр: півтонові чорнильні точки у темних зонах."""
    W, H = canvas.size
    step = rng.choice((7, 8, 10))
    d = ImageDraw.Draw(canvas)
    small = ImageOps.grayscale(canvas).resize(
        (max(1, W // step), max(1, H // step)), Image.BILINEAR)
    spx = small.load()
    for yy in range(small.size[1]):
        for xx in range(small.size[0]):
            v = spx[xx, yy]
            if v < 110:
                r0 = (110 - v) / 110 * (step / 2)
                if r0 >= 0.7:
                    cx, cy = xx * step + step // 2, yy * step + step // 2
                    d.ellipse((cx - r0, cy - r0, cx + r0, cy + r0), fill=COVER_INK)
    return canvas


def _fx_pixel(canvas, rng, colors, S):
    """Піксельне дроблення: один квадрант мозаїки «розсипається» у блохи."""
    W, H = canvas.size
    bs = rng.choice((10, 14, 18))
    qx, qy = rng.randint(0, 1), rng.randint(0, 1)
    bw, bh = W // 2, H // 2
    box = (qx * bw, qy * bh, (qx + 1) * bw, (qy + 1) * bh)
    reg = canvas.crop(box)
    reg = reg.resize((max(1, bw // bs), max(1, bh // bs)), Image.NEAREST)
    canvas.paste(reg.resize((bw, bh), Image.NEAREST), box)
    return canvas


def _fx_streaks(canvas, rng, colors, S):
    """Розтяжки: вертикальні «pixel sort» стягнуті колонки."""
    W, H = canvas.size
    px = canvas.load()
    for _ in range(rng.randint(8, 16)):
        x = rng.randint(0, W - 1)
        y0 = rng.randint(0, int(H * 0.7))
        ln = rng.randint(int(H * 0.05), int(H * 0.25))
        col = px[x, y0]
        for y in range(y0, min(H, y0 + ln)):
            px[x, y] = col
    return canvas


def _fx_grid(canvas, rng, colors, S):
    """Сітка модернізму: тонкі лінії в один колір поверх фото."""
    W, H = canvas.size
    d = ImageDraw.Draw(canvas)
    lw = max(2, int(1.4 * S))
    col = rng.choice((COVER_INK, COVER_PAPER, _hx(rng.choice(colors))))
    step = rng.choice((W // 8, W // 10, W // 12))
    for x in range(rng.randint(0, step), W, step):
        d.line((x, 0, x, H), fill=col, width=lw)
    for y in range(rng.randint(0, step), H, step):
        d.line((0, y, W, y), fill=col, width=lw)
    return canvas


def _fx_diagonal(canvas, rng, colors, S):
    """Діагональні площини: напівпрозорі кольорові клини з кута в кут."""
    W, H = canvas.size
    dm = Image.new('L', (W, H), 0)
    dd = ImageDraw.Draw(dm)
    k = rng.choice((-1, 1))
    for _ in range(rng.randint(2, 4)):
        w0 = rng.randint(int(H * 0.10), int(H * 0.30))
        x0 = rng.randint(-H, W)
        dd.polygon([(x0, H), (x0 + w0, H), (x0 + w0 + k * H, 0), (x0 + k * H, 0)],
                   fill=rng.randint(90, 160))
    acc = _hx(rng.choice(colors))
    return Image.composite(Image.new('RGB', (W, H), acc), canvas, dm)


def _fx_grain(canvas, rng, colors, S):
    """Зерно: друкарський шум по всій площі."""
    noise = Image.effect_noise(canvas.size, rng.choice((18, 26, 34))).convert('RGB')
    return Image.blend(canvas, noise, rng.uniform(0.06, 0.12))


COVER_FX = [_fx_glitch, _fx_scanlines, _fx_bars, _fx_poster, _fx_offset,
            _fx_halftone, _fx_pixel, _fx_streaks, _fx_grid, _fx_diagonal,
            _fx_grain]


def make_cover_mosaic(date_d, number, w_pt, h_pt, out_path, tiles):
    """Мозаїка дня: сітка 4×2 із фото сьогоднішніх матеріалів. Кожне фото —
    з легким дуетон-відтінком кольору своєї рубрики, чорнильна сітка між
    плитками і бейдж випуску. tiles — [(шлях_до_jpg, колір_рубрики), …]."""
    S = COVER_SCALE
    W, H = int(w_pt * S), int(h_pt * S)
    cols, rows = 4, 2
    tw, th = W // cols, H // rows
    ink = (24, 21, 17)
    rng = random.Random(f'mosaic-{date_d.isoformat()}-{number}')
    order = list(range(len(tiles)))
    rng.shuffle(order)
    canvas = Image.new('RGB', (W, H), ink)
    for i in range(cols * rows):
        ti = order[i % len(order)]     # фото менше за клітин → повтор по колу
        path, color = tiles[ti]
        im = Image.open(path).convert('RGB')
        if i >= len(order):
            # повторне фото: інше кадрування і дзеркало — клітина не «пуста»
            if rng.random() < 0.6:
                im = im.transpose(Image.FLIP_LEFT_RIGHT)
            zw = rng.uniform(0.72, 0.9)
            w2, h2 = im.size
            cw, ch = max(1, int(w2 * zw)), max(1, int(h2 * zw))
            x0 = rng.randint(0, w2 - cw)
            y0 = rng.randint(0, h2 - ch)
            im = im.crop((x0, y0, x0 + cw, y0 + ch))
        im = ImageOps.fit(im, (tw, th), Image.LANCZOS, centering=(0.5, 0.42))
        # дуетон: трохи кольору рубрики, щоб мозаїка не була випадковою
        im = Image.blend(im, Image.new('RGB', im.size, _hx(color)), 0.16)
        im = ImageEnhance.Contrast(im).enhance(1.05)
        canvas.paste(im, ((i % cols) * tw, (i // cols) * th))
    d = ImageDraw.Draw(canvas)
    lw = max(2, int(1.6 * S))
    for cix in range(1, cols):
        d.line((cix * tw, 0, cix * tw, H), fill=ink, width=lw)
    for rix in range(1, rows):
        d.line((0, rix * th, W, rix * th), fill=ink, width=lw)
    d.rectangle((0, 0, W - 1, H - 1), outline=ink, width=lw)
    # арт-фільтри дня: 1–2 ефекти з пулу, зерно — дата випуску → щодня
    # обкладинка виглядає по-новому (глітч, полоси, ризограф, зміщений друк…)
    fx_colors = [color for _, color in tiles] or ['#B42B1E', '#1D5F8A']
    picks = rng.sample(COVER_FX, rng.choice((1, 1, 2, 2, 2)))
    for fx in picks:
        canvas = fx(canvas, rng, fx_colors, S)
        d = ImageDraw.Draw(canvas)
    _cover_badge(d, W, H, int(26 * S), S, number, date_d)
    canvas.save(out_path, 'PNG', optimize=True)
    return out_path


def make_cover_art(date_d, number, w_pt, h_pt, out_path):
    """Генеративна обкладинка випуску. Щодня — нова композиція в дусі
    українського конструктивізму: арки, сонце, смуги, півтонові точки,
    силуети міста. Детерміновано за датою: перегенерація дає той самий малюнок.
    Повертає шлях до PNG (issues/cover-<дата>.png)."""
    rng = random.Random(f'cover-{date_d.isoformat()}-{number}')
    S = COVER_SCALE
    W, H = int(w_pt * S), int(h_pt * S)
    pal = _cover_palettes(rng)
    cols = [_hx(c) for c in pal]
    ink = (24, 21, 17)
    paper = (249, 246, 238)
    im = Image.new('RGB', (W, H), paper)
    d = ImageDraw.Draw(im)
    style = rng.choice(['arch', 'sunrise', 'ribbons', 'city', 'orbit'])
    m = int(26 * S)                                  # внутрішні поля

    if style == 'arch':
        r = int(H * rng.uniform(0.52, 0.66))
        cx = int(W * rng.uniform(0.22, 0.34))
        cy = H - int(20 * S)
        d.pieslice((cx - r, cy - r, cx + r, cy + r), 180, 360, fill=cols[0])
        r2 = int(r * 0.62)
        d.pieslice((cx - r2, cy - r2, cx + r2, cy + r2), 180, 360, fill=cols[1])
        d.ellipse((W - int(W * 0.30) - r2 // 2, m, W - int(W * 0.30) + r2 // 2,
                   m + r2), fill=cols[2])
        bw = int(W * 0.10)
        d.polygon([(int(W * 0.46), H), (int(W * 0.46) + bw, H),
                   (int(W * 0.78), 0), (int(W * 0.78) - bw, 0)], fill=cols[3])
        _halftone(d, (m, m, int(W * 0.20), int(H * 0.42)), ink, rng)
    elif style == 'sunrise':
        bands = 5
        bh = (H - 2 * m) // bands
        for i in range(bands):
            y0 = m + i * bh
            d.rectangle((m + i * int(14 * S), y0, W - m - i * int(14 * S),
                         y0 + bh - int(3 * S)), fill=cols[i % 4])
        r = int(H * rng.uniform(0.30, 0.38))
        cx, cy = int(W * rng.uniform(0.68, 0.78)), int(H * 0.46)
        d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=paper, outline=ink, width=max(3, int(2.4 * S)))
        d.ellipse((cx - r * 0.55, cy - r * 0.55, cx + r * 0.55, cy + r * 0.55), fill=cols[0])
        _halftone(d, (m, H - int(H * 0.22), int(W * 0.30), H - m), cols[1], rng)
    elif style == 'ribbons':
        n = 4
        gap = int(W / (n + rng.uniform(2.4, 3.6)))
        x0 = int(rng.uniform(0, 0.16) * W)
        for i in range(n):
            wbar = int(rng.uniform(0.045, 0.085) * W)
            top = m + i * gap
            d.polygon([(x0 + i * gap, H), (x0 + i * gap + wbar, H),
                       (x0 + i * gap + int(W * 0.34), 0),
                       (x0 + i * gap + int(W * 0.34) - wbar, 0)], fill=cols[i % 4])
        r = int(H * 0.30)
        cx, cy = int(W * 0.82), int(H * 0.34)
        d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=cols[0], outline=ink, width=max(3, int(2 * S)))
        _halftone(d, (int(W * 0.55), H - int(H * 0.30), W - m, H - m), ink, rng)
    elif style == 'city':
        r = int(H * rng.uniform(0.42, 0.55))
        cx, cy = int(W * rng.uniform(0.62, 0.74)), int(H * 0.40)
        d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=cols[0])
        base = H - int(18 * S)
        x = m
        i = 0
        while x < W - m:
            bw = int(rng.uniform(0.05, 0.13) * W)
            bh = int(rng.uniform(0.22, 0.52) * H)
            col = cols[(i + 1) % 4] if i % 3 else cols[i % 4]
            d.rectangle((x, base - bh, min(x + bw, W - m), base), fill=col)
            if rng.random() < 0.6:
                d.rectangle((x, base - bh, min(x + bw, W - m), base),
                            outline=paper, width=max(2, int(1.4 * S)))
            x += bw + int(rng.uniform(0.006, 0.03) * W)
            i += 1
        _halftone(d, (m, m, int(W * 0.16), int(H * 0.30)), ink, rng)
    else:  # orbit
        cx, cy = int(W * 0.40), int(H * 0.52)
        for k, rr in enumerate((0.18, 0.30, 0.42, 0.54)):
            r = int(H * rr * rng.uniform(0.92, 1.1))
            ccol = cols[k % 4]
            d.ellipse((cx - r, cy - r, cx + r, cy + r),
                      outline=ccol, width=max(4, int(3.4 * S)))
        r0 = int(H * 0.16)
        d.ellipse((cx - r0, cy - r0, cx + r0, cy + r0), fill=cols[0])
        for k in range(9):
            ang = rng.uniform(0, 6.28)
            rr = int(H * rng.choice((0.30, 0.42, 0.54)))
            px, py = (cx + rr * 1.55 * math.cos(ang),
                      cy + rr * math.sin(ang))
            dr = int(rng.uniform(3, 7) * S)
            d.ellipse((px - dr, py - dr, px + dr, py + dr), fill=cols[(k + 1) % 4])
        _halftone(d, (W - int(W * 0.20), m, W - m, int(H * 0.5)), ink, rng)

    # бейдж випуску: номер і дата прямо в обкладинці
    _cover_badge(d, W, H, m, S, number, date_d)
    im.save(out_path, 'PNG', optimize=True)
    return out_path


# ---------------------------------------------------------- контекст випуску
class Ctx:
    def __init__(self, pool, rng):
        self.pool = pool
        self.rng = rng
        self.queues = {cat: [s for s in pool if s['category'] == cat] for cat in CATS}
        self.counts = {cat: len(self.queues[cat]) for cat in CATS}
        self.rest = deque(pool)
        self.used_ids = set()
        self.used_urls = set()
        self.quote = None
        self.number = None
        self.sources_sample = sorted({s['source'] for s in pool})
        # матеріали з фото — окрема черга для заповнення пустих слотів
        self.photo_pool = deque([s for s in pool if s['images']])

    def _consume(self, st):
        self.used_ids.add(st['id'])
        try:
            self.rest.remove(st)
        except ValueError:
            pass
        return st

    def take(self, cat=None, require_img=False, require_body=True):
        """Взяти наступний матеріал. За замовчуванням лише з тілом статті —
        заголовок без тексту не може стати «матеріалом» смуги; порожні йдуть
        у короткі блоки через brief()."""
        order = ([cat] if cat else []) + [c for c in CATS if c != cat]
        for c in order:
            for st in self.queues[c]:
                if st['id'] in self.used_ids:
                    continue
                if require_body and not st.get('has_body', True):
                    continue
                if require_img and not st['images']:
                    continue
                if st['images'] and all(u in self.used_urls for u in st['images']) and require_img:
                    continue
                return self._consume(st)
        return None

    def brief(self):
        while self.rest:
            st = self.rest.popleft()
            if st['id'] not in self.used_ids:
                self.used_ids.add(st['id'])
                return st
        return None

    def photo_story(self):
        """Матеріал із ще не використаним фото — для заповнення пустих
        слотів («якщо блок пустий — краще фото»). Матеріал не споживається:
        з нього лише забирається одне зображення."""
        while self.photo_pool:
            st = self.photo_pool.popleft()
            if any(u not in self.used_urls for u in st['images']):
                return st
        return None


def prepare_extras(ctx):
    for st in ctx.pool[:12]:
        for s in sentences(st['summary']):
            if 70 <= len(s) <= 200 and not s.lower().startswith(('фото', 'https', 'див', 'читайте')):
                ctx.quote = dict(text=s, source=st['source'])
                break
        if ctx.quote:
            break
    numre = re.compile(r'(\d[\d\s.,]{0,11})\s?(млрд|млн|тис|%|\$|€|грн|billion|million)')
    for st in ctx.pool[:30]:
        m = numre.search(st['summary'])
        if m:
            ctx.number = dict(num=norm(m.group(0)), label=first_sentence(st['summary'], 110),
                              source=st['source'])
            break


# ---------------------------------------------------------- сторінки
WB_FRONT = 64             # низ робочої зони передньої смуги (над колонтитулом y=40)


def draw_cover_band(c, date_d, num_label, cover_path, caption=None):
    """Обкладинка дня під логотипом на стор. 1: зображення + підпис.
    Повертає верх робочої зони (y) для матеріалів."""
    ytop = PH - OT
    mh = draw_masthead(c)
    ct = ytop - mh - 12
    if cover_path and os.path.exists(cover_path):
        cw_ = PW - 2 * M
        c.drawImage(cover_path, M, ct - COVER_H, cw_, COVER_H)
        cap_y = ct - COVER_H - 11
        c.setFont('Sans', 7.0)
        c.setFillColor(GRAY)
        _spaced(c, M, cap_y, (caption or 'ОБКЛАДИНКА ВИПУСКУ').upper(), 'Sans', 7.0, 1.1)
        c.drawRightString(PW - M, cap_y, 'ПАЛІТРА — КОЛЬОРИ РУБРИК ДНЯ')
        c.setFillColor(INK)
        return ct - COVER_H - 26
    return ct


def band_story(c, st, x, y, w, h, ctx):
    """Компактний матеріал нижньої смуги стор. 1 (без фото): кікер,
    заголовок, біллайн і текст у межах h. Повертає зайняту висоту
    (0 — матеріалу немає)."""
    if st is None or h < 56:
        return 0.0
    used = draw_kicker(c, CAT_LABEL[st['category']], x, y,
                       cat_color(st['category']))
    hp, hph = fit_headline(st['title'], w, 40, 'small')
    draw_par(c, hp, x, y - used)
    used += hph + 4
    used += draw_byline(c, st, x, y - used)
    rem = h - used - 2
    if rem > 14:
        used_t, _ = trim(st['summary'] or st['title'], ST['small'], w, rem)
        if used_t:
            p, ph = make_par(used_t, ST['small'], w)
            draw_par(c, p, x, y - used)
            used += ph + 2
    return used


def draw_front(c, ctx, date_d, num_label, layout, cover_path=None, cover_caption=None):
    page_furniture(c, date_d, num_label, 'ГОЛОВНЕ', 1, accent=cat_color('ukraine'))
    wt = draw_cover_band(c, date_d, num_label, cover_path, cover_caption)
    H = wt - WB_FRONT
    W = PW - 2 * M
    if layout == 'F1':
        lead_w = 4 * CW + 3 * GUT
        lead_h = 305
        story_slot(c, ctx.take(), M, wt, lead_w, lead_h, 'lead', 'top', ctx)
        x5, w5 = colrect(4, 1)
        briefs_block(c, 'КОРОТКО', x5, wt, w5, H, ctx, color=cat_color('world'))
        row_y = wt - lead_h - 14
        row_h = row_y - WB_FRONT
        sw = (lead_w - GUT) / 2
        story_slot(c, ctx.take(), M, row_y, sw, row_h, 'big', 'top', ctx)
        story_slot(c, ctx.take(), M + sw + GUT, row_y, sw, row_h, 'big', 'top', ctx)
    elif layout == 'F2':
        lead_h = 275
        st = ctx.take()
        if st:
            used = draw_kicker(c, CAT_LABEL[st['category']], M, wt, cat_color(st['category']))
            hp, hph = fit_headline(st['title'], W, 66, 'lead')
            draw_par(c, hp, M, wt - used)
            used += hph + 5
            used += draw_byline(c, st, M, wt - used)
            rem = lead_h - used - 8
            style = text_style(st, 'lead')
            words = (st['summary'] or st['title']).split()
            if st['images']:
                ih = max(120, rem - 16)          # фото заповнює ліву частину повністю
                got = draw_img_block(c, st, M, wt - used, 380, ih, ctx)
            else:
                got = 0
            if got:
                bx1 = M + 380 + 18
                bw = (PW - M - bx1 - GUT) / 2
                bx2 = bx1 + bw + GUT
            else:
                bw = (W - GUT) / 2
                bx1, bx2 = M, M + bw + GUT
            t1, _ = trim(' '.join(words), style, bw, rem)
            k = len(t1.split()) - (1 if t1.endswith('…') else 0)
            t2, _ = trim(' '.join(words[k:]), style, bw, rem)
            ytxt = wt - used
            p1, ph1 = make_par(t1 or ' ', style, bw)
            draw_par(c, p1, bx1, ytxt)
            if t2:
                p2, ph2 = make_par(t2, style, bw)
                draw_par(c, p2, bx2, ytxt)
            # якщо анотація коротка — заповнюємо обидві колонки рубрикою «також»
            if rem - ph1 > 44:
                fill_more(c, bx1, ytxt - ph1, bw, rem - ph1, ctx, max_items=12,
                          color=cat_color(st['category']))
            if t2:
                if rem - ph2 > 44:
                    fill_more(c, bx2, ytxt - ph2, bw, rem - ph2, ctx, max_items=12,
                              color=cat_color(st['category']))
            elif rem > 44:
                fill_more(c, bx2, ytxt, bw, rem, ctx, max_items=12,
                          color=cat_color(st['category']))
        else:
            briefs_block(c, 'ГОЛОВНЕ', M, wt, W, lead_h, ctx, color=cat_color('ukraine'))
        row_y = wt - lead_h - 14
        row_h = row_y - WB_FRONT
        sw = (W - 2 * GUT) / 3
        for i in range(3):
            story_slot(c, ctx.take(), M + i * (sw + GUT), row_y, sw, row_h, 'mid', 'top', ctx)
    else:  # F3
        left_h = 420
        story_slot(c, ctx.take(), M, wt, 2 * CW + GUT, left_h, 'lead', 'bottom', ctx)
        # середня секція — колонки 2–3; колонка 4 лишається правій рейці
        # (КОРОТКО + ЦИФРА ДНЯ), інакше блоки налазять один на одного
        cx, cw3 = colrect(2, 2)
        ph_st = ctx.take(require_img=True)
        if ph_st:
            got = draw_img_block(c, ph_st, cx, wt, cw3, 225, ctx)
            if not got:
                briefs_block(c, 'У ФОКУСІ', cx, wt, cw3, left_h, ctx,
                             color=cat_color(ph_st['category']))
            else:
                sm_h = left_h - got - 12
                sw2 = (cw3 - GUT) / 2
                story_slot(c, ctx.take(), cx, wt - got - 12, sw2, sm_h, 'small', 'none', ctx)
                story_slot(c, ctx.take(), cx + sw2 + GUT, wt - got - 12, sw2, sm_h, 'small', 'none', ctx)
        else:
            briefs_block(c, 'У ФОКУСІ', cx, wt, cw3, left_h, ctx, color=cat_color('culture'))
        x5, w5 = colrect(4, 1)
        briefs_block(c, 'КОРОТКО', x5, wt, w5, 290, ctx, color=cat_color('society'))
        number_block(c, x5, wt - 290 - 14, w5, left_h - 290 - 14, ctx,
                     color=cat_color('economy'))
        band_y = wt - left_h - 14
        band_h = band_y - WB_FRONT
        bw = (W - 2 * GUT) / 3
        for i, cat in enumerate(FRONT_BAND):
            bx = M + i * (bw + GUT)
            st = ctx.take(cat) or ctx.take()
            used = band_story(c, st, bx, band_y, bw, band_h * 0.56, ctx)
            if st is None:
                # рубрика дня порожня — вся висота колонки під короткі новини
                briefs_block(c, CAT_LABEL[cat], bx, band_y, bw, band_h, ctx,
                             color=cat_color(cat))
                continue
            # низ смуги не лишаємо пустим: під першим матеріалом — другий,
            # хвіст добирають короткі новини (раніше тут стояв пробіл)
            y2 = band_y - used - 13
            h2 = y2 - WB_FRONT
            if h2 < 44:
                continue
            c.setStrokeColor(tint(CAT_COLOR[FRONT_BAND[i]], 0.45))
            c.setLineWidth(0.4)
            c.line(bx, y2 + 6, bx + bw, y2 + 6)
            st2 = ctx.take() if h2 > 96 else None
            u2 = band_story(c, st2, bx, y2, bw, h2, ctx) if st2 else 0.0
            tail = h2 - u2
            if tail > 40:
                briefs_block(c, None, bx, y2 - u2, bw, tail, ctx)
    c.showPage()


def page2(c, ctx, date_d, num_label, title, layout):
    page_furniture(c, date_d, num_label, title, 2, accent=cat_color('war'))
    wt = PH - OT
    used_t = section_title(c, title, wt, accent=cat_color('war'))
    wt -= used_t + 12
    H = wt - OB
    W = PW - 2 * M
    if layout == 'A':
        big_w = 3 * CW + 2 * GUT
        story_slot(c, ctx.take('ukraine') or ctx.take('war') or ctx.take(), M, wt, big_w, 520, 'big', 'top', ctx)
        rx, rw = colrect(3, 2)
        story_slot(c, ctx.take('world') or ctx.take(), rx, wt, rw, 253, 'mid', 'top', ctx)
        story_slot(c, ctx.take('war') or ctx.take('world') or ctx.take('politics'), rx, wt - 267, rw, 253, 'mid', 'top', ctx)
        row_y = wt - 520 - 14
        row_h = 330
        story_slot(c, ctx.take('politics') or ctx.take(), M, row_y, 2 * CW + GUT, row_h, 'mid', 'top', ctx)
        bx, bw = colrect(2, 2)
        briefs_block(c, 'ПОЛІТИКА ДНЯ', bx, row_y, bw, row_h, ctx, color=cat_color('politics'))
        qx, qw = colrect(4, 1)
        briefs_block(c, 'КОРОТКО', qx, row_y, qw, row_h, ctx, color=cat_color('world'))
        py = row_y - row_h - 12
        ph2 = H - 520 - 14 - row_h - 12
        photo_card(c, ctx.take(require_img=True), M, py, big_w, ph2, ctx)
        photo_card(c, ctx.take(require_img=True), M + big_w + GUT, py, W - big_w - GUT, ph2, ctx)
    elif layout == 'B':
        x1, w1 = colrect(0, 1)
        briefs_block(c, 'УКРАЇНА', x1, wt, w1, H, ctx, color=cat_color('ukraine'))
        cx, cw = colrect(1, 2)
        story_slot(c, ctx.take('world') or ctx.take(), cx, wt, cw, 460, 'big', 'top', ctx)
        story_slot(c, ctx.take('war') or ctx.take('ukraine') or ctx.take(), cx, wt - 474, cw, 300, 'mid', 'top', ctx)
        briefs_block(c, 'СВІТ', cx, wt - 788, cw, H - 788, ctx, color=cat_color('world'))
        rx, rw = colrect(3, 2)
        story_slot(c, ctx.take('ukraine') or ctx.take('politics') or ctx.take(), rx, wt, rw, 500, 'big', 'top', ctx)
        briefs_block(c, 'КОРОТКО', rx, wt - 514, rw, 300, ctx, color=cat_color('society'))
        quote_block(c, rx, wt - 828, rw, H - 828, ctx, color=cat_color('culture'))
    else:  # C
        pw1 = 3 * CW + 2 * GUT
        photo_card(c, ctx.take(require_img=True), M, wt, pw1, 340, ctx)
        story_slot(c, ctx.take('politics') or ctx.take(), M + pw1 + GUT, wt, W - pw1 - GUT, 340, 'big', 'top', ctx)
        row2_y = wt - 340 - 14
        sw = (W - 2 * GUT) / 3
        for i in range(3):
            story_slot(c, ctx.take(), M + i * (sw + GUT), row2_y, sw, 300, 'mid', 'top', ctx)
        row3_y = row2_y - 300 - 12
        row3_h = H - 340 - 14 - 300 - 12
        for i, (lab, cat) in enumerate((('УКРАЇНА', 'ukraine'), ('ОБОРОНА', 'war'), ('СВІТ', 'world'))):
            briefs_block(c, lab, M + i * (sw + GUT), row3_y, sw, row3_h, ctx,
                         color=cat_color(cat))
    c.showPage()


def page3(c, ctx, date_d, num_label, title, layout):
    page_furniture(c, date_d, num_label, title, 3, accent=cat_color('economy'))
    wt = PH - OT
    used_t = section_title(c, title, wt, accent=cat_color('economy'))
    wt -= used_t + 12
    H = wt - OB
    W = PW - 2 * M
    if layout == 'A':
        big_w = 3 * CW + 2 * GUT
        story_slot(c, ctx.take('economy') or ctx.take(), M, wt, big_w, 500, 'big', 'top', ctx)
        # «РИНКИ» займає колонки 3–4: вузька колонка 4 лишала б пустоту
        # на всю висоту ряду у колонці 3
        rx, rw = colrect(3, 2)
        briefs_block(c, 'РИНКИ', rx, wt, rw, 500, ctx, color=cat_color('economy'))
        row2_y = wt - 500 - 14
        story_slot(c, ctx.take('tech') or ctx.take('science') or ctx.take(), M, row2_y, 2 * CW + GUT, 330, 'mid', 'top', ctx)
        story_slot(c, ctx.take('crypto') or ctx.take('culture') or ctx.take(), M + (2 * CW + GUT) + GUT, row2_y, 2 * CW + GUT, 330, 'mid', 'top', ctx)
        qx, qw = colrect(4, 1)
        briefs_block(c, 'КОРОТКО', qx, row2_y, qw, 330, ctx, color=cat_color('tech'))
        row3_y = row2_y - 330 - 12
        row3_h = H - 500 - 14 - 330 - 12
        story_slot(c, ctx.take('sport') or ctx.take(), M, row3_y, 2 * CW + GUT, row3_h, 'mid', 'none', ctx)
        nx, nw = colrect(2, 2)
        number_block(c, nx, row3_y, nw, row3_h, ctx, color=cat_color('economy'))
        qbx, qbw = colrect(4, 1)
        quote_block(c, qbx, row3_y, qbw, row3_h, ctx, color=cat_color('science'))
    elif layout == 'B':
        story_slot(c, ctx.take('tech') or ctx.take('science') or ctx.take(), M, wt, 3 * CW + 2 * GUT, 520, 'big', 'top', ctx)
        rx, rw = colrect(3, 2)
        story_slot(c, ctx.take('economy') or ctx.take(), rx, wt, rw, 253, 'mid', 'top', ctx)
        story_slot(c, ctx.take('crypto') or ctx.take('economy') or ctx.take('world'), rx, wt - 267, rw, 253, 'mid', 'top', ctx)
        row2_y = wt - 520 - 14
        story_slot(c, ctx.take('culture') or ctx.take(), M, row2_y, 2 * CW + GUT, 320, 'mid', 'top', ctx)
        story_slot(c, ctx.take('science') or ctx.take('health') or ctx.take(), M + (2 * CW + GUT) + GUT, row2_y, 2 * CW + GUT, 320, 'mid', 'top', ctx)
        qx, qw = colrect(4, 1)
        briefs_block(c, 'КОРОТКО', qx, row2_y, qw, 320, ctx, color=cat_color('science'))
        row3_y = row2_y - 320 - 12
        row3_h = H - 520 - 14 - 320 - 12
        photo_card(c, ctx.take(require_img=True), M, row3_y, 3 * CW + 2 * GUT, row3_h, ctx)
        briefs_block(c, 'РІЗНЕ', M + (3 * CW + 2 * GUT) + GUT, row3_y, W - (3 * CW + 2 * GUT) - GUT, row3_h, ctx,
                     color=cat_color('society'))
    else:  # C
        big_w = 3 * CW + 2 * GUT
        story_slot(c, ctx.take('economy') or ctx.take(), M, wt, big_w, 440, 'big', 'top', ctx)
        rx, rw = colrect(3, 2)
        story_slot(c, ctx.take('culture') or ctx.take(), rx, wt, rw, 440, 'mid', 'top', ctx)
        row2_y = wt - 440 - 14
        story_slot(c, ctx.take('health') or ctx.take('society') or ctx.take(), M, row2_y, 2 * CW + GUT, 300, 'mid', 'top', ctx)
        story_slot(c, ctx.take('sport') or ctx.take(), M + (2 * CW + GUT) + GUT, row2_y, 2 * CW + GUT, 300, 'mid', 'top', ctx)
        qx, qw = colrect(4, 1)
        briefs_block(c, 'КОРОТКО', qx, row2_y, qw, 300, ctx, color=cat_color('health'))
        row3_y = row2_y - 300 - 12
        row3_h = H - 440 - 14 - 300 - 12
        photo_card(c, ctx.take(require_img=True), M, row3_y, big_w, row3_h, ctx)
        photo_card(c, ctx.take(require_img=True), M + big_w + GUT, row3_y, W - big_w - GUT, row3_h, ctx)
    c.showPage()


def page4(c, ctx, date_d, num_label, title, number, sw, epl_data, cyber, ai):
    page_furniture(c, date_d, num_label, title, 4, accent=cat_color('cyber'))
    wt = PH - OT
    used_t = section_title(c, title, wt, accent=cat_color('eupo'))
    wt -= used_t + 12
    H = wt - OB
    W = PW - 2 * M
    key_h = 230
    sw_ = (W - 3 * GUT) / 4
    for i, cat in enumerate(SPECIAL_CATS):
        # вузькі рубрики отримують власні смуги щодня: без явного слота
        # вони вибиралися лише «за залишком» і часто не потрапляли в номер
        st = ctx.take(cat) or ctx.take()
        story_slot(c, st, M + i * (sw_ + GUT), wt, sw_, key_h, 'mid', 'top', ctx)
    dy = wt - key_h - 14
    d_h = 455
    digest_block(c, M, dy, W, d_h, ctx, cols=3)
    sy = dy - d_h - 12
    s_h = 196
    daily_strip(c, M, sy, W, s_h, sw, epl_data, cyber, ai)
    by = sy - s_h - 12
    b_h = H - key_h - 14 - d_h - 12 - s_h - 12
    quote_block(c, M, by, 3 * CW + 2 * GUT, b_h, ctx)
    imprint_box(c, M + (3 * CW + 2 * GUT) + GUT, by, W - (3 * CW + 2 * GUT) - GUT, b_h, date_d, number, ctx)
    c.showPage()


# ---------------------------------------------------------- превʼю та дані сайту
def make_previews(pdf_path, date_str):
    out_dir = os.path.join(PREVIEWS, date_str)
    os.makedirs(out_dir, exist_ok=True)
    try:
        subprocess.run(['pdftoppm', '-r', '100', '-jpeg', '-jpegopt', 'quality=78',
                        pdf_path, os.path.join(TMP, 'pg')], check=True, timeout=300)
    except Exception as e:
        print(f"  [!] прев'ю пропущено (pdftoppm): {e}")
        return []
    pages = sorted(f for f in os.listdir(TMP) if f.startswith('pg') and f.endswith('.jpg'))
    spreads = []
    if len(pages) >= 4:
        # газетна логіка розворотів: зовнішній розворот — зліва стор. 4,
        # справа стор. 1 (обкладинка); внутрішній — стор. 2 | 3
        for pair, name in (((pages[3], pages[0]), 'spread-1.jpg'),
                           ((pages[1], pages[2]), 'spread-2.jpg')):
            ia = Image.open(os.path.join(TMP, pair[0]))
            ib = Image.open(os.path.join(TMP, pair[1]))
            gap = 26
            im = Image.new('RGB', (ia.width + ib.width + gap, max(ia.height, ib.height)), (249, 246, 238))
            im.paste(ia, (0, 0))
            im.paste(ib, (ia.width + gap, 0))
            out = os.path.join(out_dir, name)
            im.save(out, 'JPEG', quality=80)
            tw = 640
            th = int(im.height * tw / im.width)
            im.resize((tw, th), Image.LANCZOS).save(
                os.path.join(out_dir, name.replace('.jpg', '-small.jpg')), 'JPEG', quality=78)
            spreads.append(f'issues/previews/{date_str}/{name}')
    for f in os.listdir(TMP):
        if f.startswith('pg'):
            try:
                os.remove(os.path.join(TMP, f))
            except OSError:
                pass
    return spreads


def issue_number(date_str):
    n = 0
    for f in os.listdir(META_DIR):
        if f.endswith('.json') and f[:-5] != date_str:
            n += 1
    return n + 1


def write_site_data(current_meta):
    metas = []
    for f in os.listdir(META_DIR):
        if f.endswith('.json'):
            try:
                with open(os.path.join(META_DIR, f), encoding='utf-8') as fh:
                    metas.append(json.load(fh))
            except Exception:
                pass
    metas.sort(key=lambda m: m.get('date', ''), reverse=True)
    data = dict(generatedAt=current_meta['generatedAt'], latest=current_meta, issues=metas[:100])
    path = os.path.join(ISSUES, 'data.js')
    with open(path, 'w', encoding='utf-8') as fh:
        fh.write('window.IBONARIUM_DATA = ')
        fh.write(json.dumps(data, ensure_ascii=False, indent=1))
        fh.write(';\n')
    print(f"  [+] дані сайту: {path} (випусків в архіві: {len(metas)})")


# ---------------------------------------------------------- головне
# вузькі спеціалізовані рубрики — щодня мають власні смуги на стор. 4
SPECIAL_CATS = ('eupo', 'cyber', 'ai', 'books')
COMBOS = [
    dict(p2='УКРАЇНА ТА ОБОРОНА', p3='СВІТ ТА ПОЛІТИКА',
         p4='ЄВРОПОЛІТИКА · КІБЕРАТАКИ · ШІ · КНИЖКИ',
         band=('economy', 'tech', 'sport')),
    dict(p2='УКРАЇНА', p3='СВІТ ТА ЕКОНОМІКА',
         p4='ЄВРОСОЮЗ · КІБЕРБЕЗПЕКА · ШІ · КНИЖКОВИЙ РИНОК',
         band=('science', 'crypto', 'culture')),
    dict(p2='ОБОРОНА ТА СУСПІЛЬСТВО', p3='УКРАЇНА ТА ЕКОНОМІКА',
         p4='ЄВРОПЕЙСЬКА ПОЛІТИКА · КІБЕРБЕЗПЕКА · ШІ · КНИЖКИ',
         band=('health', 'society', 'crypto')),
]
FRONT_BAND = COMBOS[0]['band']


def main():
    global FRONT_BAND, DEBUG_ON
    ap = argparse.ArgumentParser(description='IBONARIUM PRESS — генерація щоденного випуску')
    ap.add_argument('--date', default=None, help='дата випуску YYYY-MM-DD')
    ap.add_argument('--no-images', action='store_true', help='не завантажувати фотографії')
    ap.add_argument('--no-cover', action='store_true', help='без генеративної обкладинки')
    ap.add_argument('--max-stories', type=int, default=120)
    ap.add_argument('--debug-frames', action='store_true', help='малювати рамки блоків (контроль верстки)')
    args = ap.parse_args()
    DEBUG_ON = args.debug_frames

    if args.date:
        date_d = datetime.strptime(args.date, '%Y-%m-%d').date()
    else:
        date_d = datetime.now(KYIV).date()
    date_str = date_d.isoformat()

    print(f'IBONARIUM PRESS — випуск за {fmt_date_uk(date_d)} ({date_str})')
    print('1/5 Збір новин…')
    pool = collect_news(args.max_stories)
    if not pool:
        print('Помилка: жодне джерело не відповіло — випуск не згенеровано.')
        sys.exit(1)
    if args.no_images:
        for st in pool:
            st['images'] = []
    print('2/5 Переклад українською…')
    try:
        import translate
        translate.localize_pool(pool)
    except Exception as e:
        print(f'  [!] переклад пропущено: {str(e)[:140]}')
    # Правило редакції: номер виходить українською. Матеріал, який не
    # вдалося перекласти (заголовок лишився іноземним), у випуск не
    # потрапляє — краще менше сторінок матеріалу, ніж чужа мова в газеті.
    # Виняток: матеріал з іноземного фіду, що прийшов уже кирилицею.
    try:
        from translate import LANGS as _FOREIGN, is_cyrillic as _cyr
    except Exception:
        _FOREIGN, _cyr = (), (lambda s: False)
    before = len(pool)
    pool = [s for s in pool
            if s.get('lang') not in _FOREIGN
            or s.get('title_en') or _cyr(s.get('title', ''))]
    if len(pool) < before:
        print(f'  [~] неперекладені іноземні матеріали вилучено: '
              f'{before - len(pool)} шт.')
    # Анотація, що не переклалася (заголовок перекладено, тіло — ні),
    # публікуватися не буде: матеріал лишається як заголовок у коротких.
    for s in pool:
        sm = (s.get('summary') or '').strip()
        if sm and not s.get('summary_en') and not _cyr(sm):
            s['summary'] = ''
            s['has_body'] = False
    print(f'3/5 Зібрано {len(pool)} унікальних матеріалів. Категоризація:')
    for cat in CATS:
        n = sum(1 for s in pool if s['category'] == cat)
        print(f'    {CAT_LABEL[cat]}: {n}')
    print('4/5 Дані колонок: космічна погода, АПЛ, кібератаки, ШІ…')
    sw = epl_data = cyber = ai = None
    try:
        import space_weather
        sw = space_weather.build()
    except Exception as e:
        print(f'  [!] космічна погода: {str(e)[:140]}')
    try:
        import epl as epl_mod
        epl_data = epl_mod.build()
    except Exception as e:
        print(f'  [!] АПЛ: {str(e)[:140]}')
    try:
        import cyber as cyber_mod
        cyber = cyber_mod.build()
    except Exception as e:
        print(f'  [!] кібератаки: {str(e)[:140]}')
    try:
        import ai as ai_mod
        ai = ai_mod.build()
    except Exception as e:
        print(f'  [!] ШІ: {str(e)[:140]}')
    sw = sw or dict(ok=False, lines=['<b>Дані NOAA SWPC</b> — тимчасово недоступні'],
                    conclusion='Свіжі дані: swpc.noaa.gov.', stats=[])
    epl_data = epl_data or dict(ok=False, table=[], news=[], season='')
    cyber = cyber or dict(ok=False, count24=0, items=[],
                          note='Моніторинг security-фідів — зʼєднання відновлюється.')
    ai = ai or dict(ok=False, count24=0, items=[],
                    note='Моніторинг AI-фідів — зʼєднання відновлюється.')

    rng = random.Random(f'ibonarium-{date_str}')
    ctx = Ctx(pool, rng)
    prepare_extras(ctx)

    number = issue_number(date_str)
    num_label = f'№ {number:03d}'
    combo = rng.choice(COMBOS)
    FRONT_BAND = combo['band']
    lay_front = rng.choice(['F1', 'F2', 'F3'])
    lay2 = rng.choice(['A', 'B', 'C'])
    lay3 = rng.choice(['A', 'B', 'C'])

    print(f'5/5 Верстка (шаблони: F={lay_front}, P2={lay2}, P3={lay3}, рубрики: '
          f'{combo["p2"]} / {combo["p3"]} / {combo["p4"]})…')
    register_fonts()
    make_styles()
    cover_path = None
    cover_caption = 'ОБКЛАДИНКА ВИПУСКУ · КОМПОЗИЦІЮ ГЕНЕРОВАНО АЛГОРИТМОМ ЗА ДАТОЮ'
    if not args.no_cover:
        try:
            # спершу пробуємо мозаїку з фото дня: топ-матеріали з зображеннями
            # (фото з водяним лого джерела та заставки-логотипи — на обкладинку
            # не беруться; запас кандидатів збільшено, щоб після відсіювання
            # заставок і недовантажених фото їх лишилося достатньо)
            tiles = []
            cands = [st for st in sorted(pool, key=lambda s: s['score'], reverse=True)
                     if st['images']
                     and st['source'] not in COVER_EXCLUDE_SOURCES][:24]
            if cands:
                with ThreadPoolExecutor(max_workers=8) as ex:
                    futs = {ex.submit(prep_image, st['images'][0], 1.60, 900): st
                            for st in cands}
                    for fut, st in futs.items():
                        p = fut.result()
                        if p:
                            tiles.append((p, CAT_COLOR.get(st['category'], '#B42B1E')))
                            ctx.used_urls.add(st['images'][0])   # фото не повториться у статті
            if len(tiles) >= 4:
                cover_path = make_cover_mosaic(date_d, number, PW - 2 * M, COVER_H,
                                               os.path.join(ISSUES, f'cover-{date_str}.png'),
                                               tiles)
                cover_caption = 'ОБКЛАДИНКА-МОЗАЇКА · ФОТО ДНЯ З РУБРИК ВИПУСКУ'
                print(f'    обкладинка-мозаїка: {len(tiles)} фото дня → {cover_path}')
            else:
                cover_path = make_cover_art(date_d, number, PW - 2 * M, COVER_H,
                                            os.path.join(ISSUES, f'cover-{date_str}.png'))
                print(f'    обкладинка генеративна (фото дня: {len(tiles)}) → {cover_path}')
        except Exception as e:
            print(f'  [!] обкладинку пропущено: {str(e)[:140]}')
            cover_path = None
    pdf_path = os.path.join(ISSUES, f'{date_str}.pdf')
    c = pdfcanvas.Canvas(pdf_path, pagesize=A3)
    c.setTitle(f'IBONARIUM PRESS — випуск {fmt_date_uk(date_d)}')
    c.setAuthor('IBONARIUM PRESS (автоматична редакція)')
    c.setSubject('Щоденний випуск: Україна та світ, 2 розвороти A3')
    lead_holder = []

    orig_take = ctx.take

    def take_wrapped(cat=None, require_img=False, require_body=True):
        st = orig_take(cat, require_img, require_body)
        if st is not None and not lead_holder:
            lead_holder.append(st)
        return st

    ctx.take = take_wrapped
    draw_front(c, ctx, date_d, num_label, lay_front, cover_path, cover_caption)
    ctx.take = orig_take
    page2(c, ctx, date_d, num_label, combo['p2'], lay2)
    page3(c, ctx, date_d, num_label, combo['p3'], lay3)
    page4(c, ctx, date_d, num_label, combo['p4'], number, sw, epl_data, cyber, ai)
    c.save()
    print(f'    PDF: {pdf_path}')

    print("5/5 Превʼю та дані сайту…")
    spreads = make_previews(pdf_path, date_str)
    lead_st = lead_holder[0] if lead_holder else (pool[0] if pool else None)
    lead_text = ''
    if lead_st:
        lead_text = ' '.join(sentences(lead_st['summary'] or '')[:3])[:320]
    meta = dict(
        date=date_str,
        number=number,
        dateHuman=fmt_date_uk(date_d),
        pdf=f'issues/{date_str}.pdf',
        cover=f'issues/cover-{date_str}.png' if cover_path else '',
        coverCaption=cover_caption,
        spreads=spreads,
        lead=dict(
            title=lead_st['title'] if lead_st else '',
            category=CAT_LABEL[lead_st['category']] if lead_st else '',
            color=CAT_COLOR.get(lead_st['category'], '#37465B') if lead_st else '#37465B',
            source=lead_st['source'] if lead_st else '',
            url=lead_st['link'] if lead_st else '',
            text=lead_text,
        ),
        headlines={cat: [dict(t=s['title'], s=s['source'], u=s['link'],
                              c=CAT_COLOR.get(cat, '#37465B'),
                              x=first_sentence(s['summary'], 150))
                         for s in ctx.queues[cat][:4]] for cat in CATS},
        counts=ctx.counts,
        total=len(pool),
        sources=ctx.sources_sample,
        layout=dict(front=lay_front, p2=lay2, p3=lay3),
        space=dict(updated=sw.get('updated'), source=sw.get('source'),
                   lines=(sw.get('lines') or [])[:8],
                   conclusion=sw.get('conclusion', '')),
        epl=dict(updated=epl_data.get('updated'), season=epl_data.get('season', ''),
                 table=epl_data.get('table', [])[:6], news=epl_data.get('news', [])),
        generatedAt=datetime.now(KYIV).isoformat(timespec='seconds'),
    )
    with open(os.path.join(META_DIR, f'{date_str}.json'), 'w', encoding='utf-8') as fh:
        json.dump(meta, fh, ensure_ascii=False, indent=1)
    write_site_data(meta)
    if OVERFLOWS:
        print(f'  [!] перевищень ширини колонок: {len(OVERFLOWS)}')
        for w_, pw_, t_ in OVERFLOWS[:8]:
            print(f'      {w_} -> {pw_}: {t_}')
    print('Готово: випуск сформовано.')


if __name__ == '__main__':
    main()
