#!/usr/bin/env python3
"""Tradução pt-BR do openGym via omniroute (OpenAI-compatível).
Uso: translate.py names|steps|ui  (retoma de onde parou; resultados em out/*.json)
Chave lida do arquivo em OMNI_KEY_FILE."""
import json, os, sys, time, urllib.request, concurrent.futures as cf

W = os.path.dirname(os.path.abspath(__file__))
URL = os.environ.get('OMNI_URL', 'http://172.20.0.2:20128/v1/chat/completions')
MODEL = os.environ.get('OMNI_MODEL', 'cmd/google/gemini-4-neon')
KEY = open(os.environ['OMNI_KEY_FILE']).read().strip()
GLOSS = open(os.path.join(W, 'glossario-ptbr.md'), encoding='utf-8').read()
os.makedirs(os.path.join(W, 'out'), exist_ok=True)

SYS_BASE = ("Você é um tradutor especialista em musculação e educação física no Brasil. "
            "Traduza para português do Brasil usando os termos que professores e alunos usam em academias brasileiras, "
            "nunca tradução literal nem português de Portugal. Siga o glossário abaixo à risca.\n\n" + GLOSS)

def call(system, user, tries=6):
    body = json.dumps({'model': MODEL, 'temperature': 0.2,
                       'response_format': {'type': 'json_object'},
                       'messages': [{'role': 'system', 'content': system}, {'role': 'user', 'content': user}]}).encode()
    for i in range(tries):
        try:
            req = urllib.request.Request(URL, body, {'Content-Type': 'application/json', 'Authorization': 'Bearer ' + KEY})
            with urllib.request.urlopen(req, timeout=240) as r:
                txt = json.load(r)['choices'][0]['message']['content'].strip()
            if txt.startswith('```'):
                txt = txt.split('\n', 1)[1].rsplit('```', 1)[0]
            return json.loads(txt)
        except Exception as e:
            print('  erro (tentativa %d): %s' % (i + 1, str(e)[:200]), flush=True)
            time.sleep(5 * (i + 1))
    return None

def run(kind, items, size, system, make_user, check):
    path = os.path.join(W, 'out', kind + '.json')
    done = json.load(open(path, encoding='utf-8')) if os.path.exists(path) else {}
    todo = [k for k in items if k not in done]
    batches = [todo[i:i + size] for i in range(0, len(todo), size)]
    print('%s: %d prontos, %d faltando, %d lotes' % (kind, len(done), len(todo), len(batches)), flush=True)
    def work(b):
        res = call(system, make_user(b))
        return b, res
    with cf.ThreadPoolExecutor(4) as ex:
        for b, res in ex.map(work, batches):
            ok = 0
            if isinstance(res, dict):
                for k in b:
                    v = res.get(k)
                    if v is not None and check(k, v):
                        done[k] = v; ok += 1
            json.dump(done, open(path + '.tmp', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
            os.replace(path + '.tmp', path)
            print('  lote %s..%s: %d/%d' % (b[0], b[-1], ok, len(b)), flush=True)
    print('%s: total %d/%d' % (kind, len(done), len(items)), flush=True)

ex = json.load(open(os.path.join(W, 'exdb.json'), encoding='utf-8'))
EX = {e['id']: e for e in ex}
kind = sys.argv[1]

if kind == 'names':
    sysn = SYS_BASE + ("\n\nTarefa: traduzir NOMES de exercícios. Responda só um objeto JSON {id: nome_ptbr}. "
                      "Nome curto, em minúsculas (exceto siglas), como apareceria numa ficha de treino. "
                      "Mantenha a informação de equipamento e variação (ex.: 'com halteres', 'na polia', 'pegada fechada', 'unilateral'). "
                      "Nomes consagrados em inglês na academia brasileira (leg press, crossover, stiff, pullover, burpee, hack) ficam em inglês.")
    run('names', list(EX), 60, sysn,
        lambda b: json.dumps({k: {'nome': EX[k]['n'], 'equipamento': EX[k]['eq'], 'músculo': EX[k]['tg']} for k in b}, ensure_ascii=False),
        lambda k, v: isinstance(v, str) and 0 < len(v) < 120)
elif kind == 'steps':
    syss = SYS_BASE + ("\n\nTarefa: traduzir o PASSO A PASSO de exercícios. Recebe {id: [passos]} e responde só JSON {id: [passos_ptbr]}, "
                      "com o mesmo número de passos, na segunda pessoa (você) e no imperativo ('Deite-se', 'Segure'), linguagem clara de professor de academia.")
    withst = [k for k in EX if EX[k]['st']]
    run('steps', withst, 12, syss,
        lambda b: json.dumps({k: EX[k]['st'] for k in b}, ensure_ascii=False),
        lambda k, v: isinstance(v, list) and len(v) == len(EX[k]['st']) and all(isinstance(s, str) and s for s in v))
elif kind == 'ui':
    ui = json.load(open(os.path.join(W, 'ui_pt.json'), encoding='utf-8'))
    keys = list(ui)
    sysu = SYS_BASE + ("\n\nTarefa: textos da interface de um app de treino. Recebe {texto_original_ingles: traducao_atual_pt_PT}. "
                      "Responda só JSON {texto_original_ingles: traducao_pt_BR}. Reescreva em português do Brasil natural "
                      "(ex.: 'Registar'→'Registrar', 'Eliminar'→'Excluir', 'ecrã'→'tela', 'telemóvel'→'celular', 'o teu'→'o seu', "
                      "'utilizador'→'usuário', 'guardar'→'salvar', 'equipa'→'equipe'). Trate o usuário por 'você'. "
                      "Mantenha exatamente os marcadores {0}, {1}, HTML, emojis e pontuação especial.")
    import re
    ph = re.compile(r'\{\d+\}')
    run('ui', keys, 50, sysu,
        lambda b: json.dumps({k: ui[k] for k in b}, ensure_ascii=False),
        lambda k, v: isinstance(v, str) and sorted(ph.findall(v)) == sorted(ph.findall(ui[k])))
