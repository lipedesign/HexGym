// Os textos que o motor escreve para as telas, a partir das funções do openGym (issue #161): o alvo de
// um exercício (o exLine), as séries e as repetições de um slot (o setsRepsOf) e a linha de uma série
// (o setLabel), todas de frontend/src/lib/history.js, que não muda. Aqui ficam duas regras do HexGym
// por cima delas:
//   - nenhum travessão (U+2014) nem meia-risca (U+2013) no texto que a pessoa vê: os dois viram o hífen
//     comum. A faixa da progressão dupla sai "8-12", e o lado ainda não feito de uma série com lados,
//     "D -" (o openGym não tem um texto para "não feito");
//   - nenhum "undefined" nem "NaN": um número do alvo que não é número sai do alvo antes do openGym ler.
//     Os que têm um padrão no openGym (as séries, os segundos, os minutos e a velocidade) ficam com o
//     padrão dele; o alvo sem repetições perde as repetições e o "8/lado" que sai delas, e diz só o que
//     tem: as séries, quando o alvo tem, a carga e o "por lado" ("2 séries · por lado", ou só "por lado"
//     num alvo que também não tem as séries, rodada 2 do PR #162).
// Só o texto que o motor escreve passa por aqui: o que a pessoa digitou (o nome de uma rotina, uma
// nota) chega às telas como está, para o editor gravar de volta o mesmo texto.
import { exLine, isPerSide, modeOf, setLabel, setsRepsOf } from '../../../../frontend/src/lib/history.js'
import { PYRAMID_MAX, isPyramid } from '../../../../frontend/src/lib/pyramid.js'
import { t, tn } from '../../../../frontend/src/lib/i18n-core.js'

const isMap = v => v !== null && typeof v === 'object' && !Array.isArray(v)

/** O texto com o travessão e a meia-risca trocados pelo hífen comum. */
export const plain = text => String(text ?? '').replace(/[\u2013\u2014]/g, '-')

// Os números de um alvo que o exLine e o setsRepsOf leem.
const NUMBERS = ['sets', 'setsMax', 'reps', 'repsMin', 'weight', 'sec', 'min', 'speed', 'incline']

// O alvo só com os números que são números, e a pirâmide só com os alvos que se leem (repetições de 1
// para cima e o "Max"); uma pirâmide sem nenhum sai, e o alvo volta a ser o de séries e repetições.
export function readableTarget(cfg) {
  const out = isMap(cfg) ? { ...cfg } : {}
  for (const k of NUMBERS) if (k in out && !(typeof out[k] === 'number' && Number.isFinite(out[k]))) delete out[k]
  if ('pyramid' in out) {
    const list = Array.isArray(out.pyramid) ? out.pyramid.filter(v => v === PYRAMID_MAX || (Number.isInteger(v) && v > 0)) : []
    if (list.length) out.pyramid = list
    else delete out.pyramid
  }
  return out
}

// Um alvo de repetições sem o número de repetições (o de um aparelho antigo, ou feito à mão).
const noReps = cfg => modeOf(cfg) === 'reps' && !isPyramid(cfg) && !(cfg.reps > 0)

// "1 série" ou "3-5 séries": as séries de um alvo sem repetições, com a faixa da progressão tripla; ''
// quando o alvo não tem as séries. Um alvo sem séries não diz "1 série" (o padrão do openGym), porque
// o treino pode ter outra conta de linhas embaixo dele.
function setsOnly(cfg) {
  const n = cfg.sets
  if (!(n > 0)) return ''
  return cfg.setsMax > n ? t('{0} sets', `${n}-${cfg.setsMax}`) : tn('{0} set', '{0} sets', n)
}

/**
 * O alvo de um exercício, como o exLine do openGym ("3 × 8-12 · 60 kg · 4-6/lado"). Sem repetições,
 * fica o que o alvo tem, entre as séries, a carga e o "por lado" ("2 séries · por lado", "por lado"),
 * ou '' quando ele não tem nada disso.
 */
export function targetText(cfg, unit, speedUnit) {
  const c = readableTarget(cfg)
  if (!noReps(c)) return plain(exLine(c, unit, speedUnit))
  // A carga é a do exLine: o mesmo alvo com uma repetição e sem os lados, menos o "1 × 1" do começo e
  // o " · " antes dela.
  const one = { ...c, reps: 1, side: false }
  delete one.repsMin
  const load = exLine(one, unit, speedUnit).slice(setsRepsOf(one).length).replace(/^ · /, '')
  return plain([setsOnly(c), load, isPerSide(c) ? t('per side') : ''].filter(Boolean).join(' · '))
}

/**
 * O resumo de um slot no editor de rotina (issue #163): o mesmo alvo do treino, o exLine do openGym que
 * o editor dele mostra inteiro ("2 × 0:30 · por lado", "3 × 16-20 · 10 kg · 8-10/lado"). Só muda o
 * alvo sem repetições e sem séries, que diz "1 série" como o setsRepsText, para o resumo nunca ficar
 * vazio nem começar pela carga ("1 série · 20 kg · por lado").
 */
export function slotText(cfg, unit, speedUnit) {
  const c = readableTarget(cfg)
  return targetText(noReps(c) && !(c.sets > 0) ? { ...c, sets: 1 } : c, unit, speedUnit)
}

/**
 * As séries e as repetições de um slot, como o setsRepsOf ("3 × 8-12"); sem repetições, as séries. Um
 * slot sem as séries diz "1 série", o padrão do openGym (setsRepsOf e o salvar da sheet), que é também
 * o número que o editor de rotina mostra no campo das séries; assim o resumo do editor nunca fica vazio
 * (rodada 2 do PR #162). Só o alvo do treino perde o "1 série", porque lá as linhas estão embaixo.
 */
export function setsRepsText(cfg) {
  const c = readableTarget(cfg)
  if (!noReps(c)) return plain(setsRepsOf(c))
  return plain(setsOnly(c.sets > 0 ? c : { ...c, sets: 1 }))
}

/** A linha de uma série, como o setLabel ("E 10×8 · D -"). Lança o que o setLabel lança. */
export const setText = (id, s, target, speedUnit) => plain(setLabel(id, s, target, speedUnit))
