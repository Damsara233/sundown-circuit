import os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
r=lambda f:open('src/'+f).read()
out=r('page.html').replace('/*GFX*/',r('g1.js')+r('g2.js')+r('g3.js')).replace('/*GAME*/',r('tracks.js')+r('game.js'))
open('index.html','w').write('<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body>\n'+out+'\n</body></html>\n')
print(len(out))
