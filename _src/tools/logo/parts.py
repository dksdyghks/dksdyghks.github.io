"""depth helpers shared by the marks (one light, upper left; no gloss)"""
from lib import *

NIGHT2 = '#24337A'   # night glass: sea-3, one step above the navy frame


def shadow_of(d, dx=0.9, dy=2.2, blur=1.6, op=0.34, col='#000'):
    i = uid('f')
    return (f'<filter id="{i}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="{f(blur)}"/></filter>'
            f'<path d="{d}" transform="translate({f(dx)} {f(dy)})" fill="{col}" fill-opacity="{op}" filter="url(#{i})"/>')


def inner_shadow(clip_d, n=64, dx=0.9, dy=1.6, blur=1.3, op=0.32, col='#000'):
    """shadow thrown on the glass by the frame's head and left jamb (an inner shadow, upper left)"""
    i, m, fl = uid('i'), uid('m'), uid('f')
    return (f'<clipPath id="{i}"><path d="{clip_d}"/></clipPath><filter id="{fl}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="{f(blur)}"/></filter>'
            f'<g clip-path="url(#{i})"><path fill-rule="evenodd" filter="url(#{fl})" fill="{col}" fill-opacity="{op}" '
            f'd="M-20 -20H{n+20}V{n+20}H-20Z{clip_d}" transform="translate({f(dx)} {f(dy)})"/></g>')


def wall(n, base, lift=0.05, drop=0.07):
    """the tile as a wall lit from the upper left: one gentle step, base colour at the centre"""
    i = uid('g')
    return (f'<linearGradient id="{i}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="{lift}"/>'
            f'<stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="{drop}"/></linearGradient>'
            f'<rect width="{n}" height="{n}" fill="{base}"/><rect width="{n}" height="{n}" fill="url(#{i})"/>')


def tileclip(n, body, r=None):
    i = uid('t'); r = n * 0.225 if r is None else r
    return f'<clipPath id="{i}"><rect width="{n}" height="{n}" rx="{f(r)}"/></clipPath><g clip-path="url(#{i})">{body}</g>'
