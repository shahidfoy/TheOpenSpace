# build.sh <toma|sena> <base> <Title>: the full model, slimmed, in public/characters
cd "$(dirname "$0")"; bash run.sh $1.py -- | grep -vE "WARN|PICT"; node vrm.mjs $1 $2 "$3" ../../public/characters/$1.vrm && node ../../scripts/slim-vrm.mjs --webp --max=2048 ../../public/characters/$1.vrm
