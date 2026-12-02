#!/usr/bin/env python3
"""
Genera docs/guia-de-uso-adoors.pdf: la guía de uso de la plataforma nueva (por rol, con la instalación en el celular).
Requiere reportlab (en Python 3.9: pip install "reportlab==4.2.5"):

    python3 docs/build_guia.py

Si cambia una pantalla o un flujo, se edita el texto de abajo y se vuelve a generar.
"""
import sys
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import KeepTogether, PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

NAVY = colors.HexColor('#0A1A5C')
ARENA = colors.HexColor('#C9A679')
SOFT = colors.HexColor('#F3F1EC')
INK = colors.HexColor('#1B2140')
MUTED = colors.HexColor('#5B6178')

ss = getSampleStyleSheet()
P = ParagraphStyle('P', parent=ss['Normal'], fontName='Helvetica', fontSize=10, leading=14.5, textColor=INK, spaceAfter=4)
H1 = ParagraphStyle('H1', parent=P, fontName='Helvetica-Bold', fontSize=17, leading=21, textColor=NAVY, spaceBefore=6, spaceAfter=8)
H2 = ParagraphStyle('H2', parent=P, fontName='Helvetica-Bold', fontSize=12.5, leading=16, textColor=NAVY, spaceBefore=10, spaceAfter=4)
H3 = ParagraphStyle('H3', parent=P, fontName='Helvetica-Bold', fontSize=10.5, textColor=INK, spaceBefore=6, spaceAfter=2)
LI = ParagraphStyle('LI', parent=P, leftIndent=14, bulletIndent=2, spaceAfter=2)
STEP = ParagraphStyle('STEP', parent=P, leftIndent=18, bulletIndent=0, spaceAfter=3)
SMALL = ParagraphStyle('SMALL', parent=P, fontSize=8.5, leading=12, textColor=MUTED)
COVER_T = ParagraphStyle('CT', parent=P, fontName='Helvetica-Bold', fontSize=30, leading=34, textColor=NAVY, alignment=TA_CENTER)
COVER_S = ParagraphStyle('CS', parent=P, fontSize=13, leading=18, textColor=MUTED, alignment=TA_CENTER)

def h1(t): return [Paragraph(t, H1), Table([['']], colWidths=[3 * cm], rowHeights=[3], style=[('BACKGROUND', (0, 0), (-1, -1), ARENA)]), Spacer(1, 8)]
def p(t): return Paragraph(t, P)
def bullets(items): return [Paragraph(t, LI, bulletText='•') for t in items]
def steps(items): return [Paragraph(t, STEP, bulletText=f'{i}.') for i, t in enumerate(items, 1)]
def tip(title, text):
    t = Table([[Paragraph(f'<b>{title}</b><br/>{text}', P)]], colWidths=[16.6 * cm])
    t.setStyle(TableStyle([('BACKGROUND', (0, 0), (-1, -1), SOFT), ('LINEBEFORE', (0, 0), (0, -1), 3, ARENA),
                           ('LEFTPADDING', (0, 0), (-1, -1), 10), ('RIGHTPADDING', (0, 0), (-1, -1), 10),
                           ('TOPPADDING', (0, 0), (-1, -1), 6), ('BOTTOMPADDING', (0, 0), (-1, -1), 6)]))
    return [Spacer(1, 4), t, Spacer(1, 6)]
def table(rows, widths):
    data = [[Paragraph(f'<b>{c}</b>' if i == 0 else c, P) for c in r] for i, r in enumerate(rows)]
    t = Table(data, colWidths=widths, repeatRows=1)
    t.setStyle(TableStyle([('BACKGROUND', (0, 0), (-1, 0), SOFT), ('GRID', (0, 0), (-1, -1), 0.4, colors.HexColor('#D9D6CC')),
                           ('VALIGN', (0, 0), (-1, -1), 'TOP'), ('TOPPADDING', (0, 0), (-1, -1), 4), ('BOTTOMPADDING', (0, 0), (-1, -1), 4)]))
    return [t, Spacer(1, 8)]

def footer(c, doc):
    c.saveState()
    c.setFont('Helvetica', 8)
    c.setFillColor(MUTED)
    c.drawString(2 * cm, 1.2 * cm, 'Adoors · Guía de uso de la plataforma')
    c.drawRightString(letter[0] - 2 * cm, 1.2 * cm, f'Página {doc.page}')
    c.restoreState()

s = []

# ───────────── portada ─────────────
s += [Spacer(1, 5 * cm), Paragraph('Guía de uso', COVER_T), Spacer(1, 6),
      Table([['']], colWidths=[4 * cm], rowHeights=[4], style=[('BACKGROUND', (0, 0), (-1, -1), ARENA)], hAlign='CENTER'), Spacer(1, 12),
      Paragraph('Plataforma Adoors', COVER_S),
      Paragraph('Para vendedores, instaladores, administración y dirección', COVER_S), Spacer(1, 6 * cm),
      Paragraph('adoors.com.mx · Acceso del personal', COVER_S), PageBreak()]

# ───────────── 1. entrar ─────────────
s += h1('1. Cómo entrar')
s += steps([
    'Abre <b>adoors.com.mx</b> y, al final de la página, toca <b>Acceso del personal</b>. También puedes ir directo a <b>adoors.com.mx/portal</b>.',
    'Escribe tu <b>correo</b> y tu <b>contraseña</b>. Con el ícono del ojo ves lo que escribes, para no equivocarte.',
    'Toca <b>Entrar</b>. Cada persona llega a su propio inicio según su rol.'])
s += tip('Contraseña olvidada', 'Toca <b>Olvidé mi contraseña</b> y te llega un correo con un enlace para crear una nueva (vence en 1 hora). Si el correo no llega, pídele a Administración que te ponga una contraseña nueva desde <b>Usuarios / Personal</b>.')
s += tip('Cuenta bloqueada', 'Después de <b>5 intentos fallidos</b> la cuenta se bloquea un tiempo (15 minutos la primera vez) y la plataforma te avisa. Espera, o pide a Administración que te ponga una contraseña nueva: eso quita el bloqueo.')
s += tip('Tu sesión', 'Si pasas unos días sin entrar, la plataforma te pide tu contraseña otra vez. Para salir, toca el ícono de salida junto a tu nombre en el menú.')

# ───────────── 2. instalar en el celular ─────────────
s += h1('2. Instalar la plataforma en tu celular')
s += [p('Puedes poner <b>Adoors</b> en la pantalla de inicio de tu celular, como cualquier app. Se abre en pantalla completa, sin barra del navegador, y no tienes que buscarla cada vez. <b>Recomendado para los instaladores en campo.</b>')]
s += [Paragraph('iPhone (Safari)', H2)]
s += steps([
    'Abre <b>adoors.com.mx/portal</b> en <b>Safari</b> (no en otro navegador) e inicia sesión.',
    'Toca el botón <b>Compartir</b>: el cuadro con una flecha hacia arriba, en la barra de abajo.',
    'Baja en el menú y toca <b>Agregar a pantalla de inicio</b>.',
    'Toca <b>Agregar</b>. Aparece el ícono azul de <b>Adoors</b> en tu pantalla de inicio.'])
s += [Paragraph('Android (Chrome)', H2)]
s += steps([
    'Abre <b>adoors.com.mx/portal</b> en <b>Chrome</b> e inicia sesión.',
    'Si aparece el aviso <b>Instala Adoors en tu celular</b>, toca <b>Instalar</b>. Si no, toca el menú de los tres puntos y elige <b>Instalar aplicación</b> (o <b>Agregar a la pantalla principal</b>).',
    'Confirma con <b>Instalar</b>. El ícono de <b>Adoors</b> queda en tu pantalla principal.'])
s += tip('Después de instalar', 'Abre siempre Adoors desde su ícono. Se actualiza sola cada vez que entras con internet. Sin señal verás la pantalla de la app con el aviso <b>Sin conexión</b>: los datos y las fotos necesitan internet, así que espera a tener señal para guardar.')

# ───────────── 3. moverse ─────────────
s += h1('3. Cómo moverte por la plataforma')
s += bullets([
    '<b>Menú:</b> en computadora está a la izquierda; en celular, con el ícono de las tres rayas arriba a la derecha. Muestra solo lo que tu rol puede usar.',
    '<b>Globo rojo:</b> el número junto a <b>Pipeline General</b> (o <b>Pipeline Personal</b>) son los prospectos pendientes por atender. Se actualiza solo.',
    '<b>Flecha Volver:</b> en cada pantalla, junto al título, te regresa a donde estabas. Si entraste directo por un enlace, te lleva a tu inicio.',
    '<b>Volver al sitio web:</b> al pie del menú, lleva a la página pública de Adoors.',
    '<b>Ver una orden:</b> toca su tarjeta. En computadora se abre una ventana; en celular, una pantalla completa con la misma información y las mismas acciones.',
    '<b>Fotos:</b> toca una miniatura para verla grande. Con las flechas (o deslizando el dedo) pasas a la siguiente; <b>Esc</b> o la X la cierran.'])
s += tip('Una ventana no se cierra al tocar afuera', 'Para que no pierdas lo que estás capturando, las ventanas se cierran solo con la <b>X</b>, con <b>Esc</b> o con sus botones (<b>Cancelar</b>, <b>Guardar</b>).')
s += [PageBreak()]

# ───────────── 4. vendedor ─────────────
s += h1('4. Vendedor')
s += [Paragraph('Tu inicio es el <b>Dashboard personal</b>: tu venta del mes, tu meta y tus comisiones. Solo ves <b>tus</b> clientes y <b>tus</b> órdenes.', P)]
s += [Paragraph('Pipeline personal: tus prospectos y órdenes', H2)]
s += bullets([
    'El <b>tablero</b> tiene una columna por etapa: Nuevo contacto, Esperando cotización, Cotización enviada, Aprobada, En ruta, Instalada, Por cobrar, Pagada, y las canceladas o rechazadas. También puedes verlo como <b>lista</b> y buscar por nombre, folio, teléfono o dirección.',
    'Para mover una orden usa <b>Mover a…</b> dentro de su tarjeta. Tú puedes avanzar hasta <b>Cotización enviada</b>; la <b>aprobación</b> la hace Administración.',
    'Si el cliente rechaza, usa <b>Cotización rechazada</b> y elige el motivo: queda en el historial y sirve para recuperar la venta.'])
s += [Paragraph('Nuevo prospecto', H2)]
s += steps(['En <b>Pipeline personal</b> toca <b>Nuevo prospecto</b>.', 'Elige un cliente que ya tengas o captura uno nuevo (nombre, teléfono, dirección).', 'Describe el <b>servicio requerido</b> y toca <b>Guardar</b>. El folio se genera solo.'])
s += [Paragraph('Levantamiento técnico', H2)]
s += [p('Abre la orden y toca <b>Capturar</b> en <b>Levantamiento</b>: tipo de servicio, equipos, <b>medidas</b> (ancho y alto), notas para cotizar e instalar y fotos. Sirve para cotizar bien y para que el instalador sepa a qué va.')]
s += [Paragraph('Abonos', H2)]
s += [p('Cuando un cliente paga, abre la orden y toca <b>Reportar abono</b>: monto, forma de pago y, si hay, la foto del comprobante. El abono queda <b>por confirmar</b> hasta que Administración lo revisa; entonces se suma al anticipo.')]
s += [Paragraph('Otras secciones', H2)]
s += table([
    ['Sección', 'Para qué sirve'],
    ['Mis clientes', 'Tus clientes y su historial. Puedes importar un contacto de tu celular.'],
    ['Comisiones y cobranza', 'Qué te toca cobrar, qué está pendiente y qué ya se pagó.'],
    ['Seguimiento 6 Meses', 'Clientes a los que conviene llamar para mantenimiento. Usa <b>Marcar como contactado</b> al hablar con ellos.'],
    ['Documentos', 'Catálogos, fichas técnicas y la guía de uso. Se abren en otra pestaña.']], [4.2 * cm, 12.4 * cm])
s += [PageBreak()]

# ───────────── 5. instalador ─────────────
s += h1('5. Instalador')
s += [p('Tu inicio es <b>Mi Agenda</b>: las instalaciones que Administración te asignó. Solo ves las <b>tuyas</b>, sin montos ni costos.')]
s += [Paragraph('Qué ves en cada instalación', H2)]
s += bullets([
    'El <b>folio</b>, el cliente, el servicio, la dirección (toca para abrirla en el mapa) y los botones <b>Llamar</b> y <b>WhatsApp</b>.',
    'La etiqueta <b>Nueva</b>: aparece en las asignaciones de las <b>últimas 48 horas</b> en las que todavía no has llegado, y esas salen <b>hasta arriba</b>. Deja de aparecer cuando marcas <b>Ya llegué</b> o pasan las 48 horas.',
    'La fecha: <b>Hoy · 10:00</b>, <b>Mañana</b>, <b>Atrasada</b> o <b>Sin fecha asignada</b>.',
    '<b>Indicaciones para ti</b>: lo que Administración o el vendedor anotaron (por ejemplo, "llevar escalera" o "hay un perro").'])
s += [Paragraph('El día de la instalación', H2)]
s += steps([
    'Toca <b>Levantamiento</b> si quieres revisar las medidas y las notas de la visita.',
    'Cuando salgas, toca <b>Salir en ruta</b>.',
    'Al llegar con el cliente, toca <b>Ya llegué</b>. Se guarda la hora de llegada.',
    'Al terminar, toca <b>Terminar</b>: agrega las fotos de <b>antes</b> y de <b>después</b>, escribe un comentario si hace falta y confirma.'])
s += tip('Las fotos', 'Puedes tomarlas con la cámara o elegirlas de la galería. Se suben al momento y, si sales de la pantalla, la plataforma recuerda las que ya subiste. Necesitas <b>internet</b>; si no hay señal, espera y reintenta con <b>Reintentar</b>.')
s += tip('Una orden terminada no se reabre', 'Al terminar, la orden pasa a <b>Instalada</b> y sale de tu agenda; la encuentras en <b>Historial</b>. Si algo quedó mal, avisa a Administración.')
s += table([
    ['Sección', 'Para qué sirve'],
    ['Mi Agenda', 'Tus instalaciones por hacer.'],
    ['Historial', 'Lo que ya terminaste, con la fecha de cierre.'],
    ['Documentos', 'Catálogos, fichas técnicas y la guía de uso.']], [4.2 * cm, 12.4 * cm])
s += [PageBreak()]

# ───────────── 6. administración ─────────────
s += h1('6. Administración')
s += [p('Administración opera todo el pipeline, pero <b>no</b> entra a las finanzas globales ni gestiona a Dirección.')]
s += table([
    ['Sección', 'Para qué sirve'],
    ['Resumen Gerencial', 'Lo que pasó hoy, en el mes y en el periodo que elijas (nuevos contactos, cotizaciones, aprobadas, en curso).'],
    ['Pipeline General', 'Todas las órdenes del equipo, de nuevo contacto a pagada. El globo rojo cuenta lo pendiente por cotizar.'],
    ['Clientes', 'Todos los clientes, con su historial de cotizaciones en PDF.'],
    ['Cobranza', 'Lo que falta por cobrar y los abonos.'],
    ['Comisiones', 'Comisiones de vendedores: pendientes y pagadas.'],
    ['Seguimiento 6 Meses', 'Mantenimientos por contactar.'],
    ['Mi Tablero Comercial / Mi Dashboard Personal', 'Administración también vende: aquí está tu propio pipeline y tus números.'],
    ['Usuarios / Personal', 'Altas, edición y bajas del equipo (ver abajo).'],
    ['Documentos', 'Subir y borrar catálogos y guías para todo el equipo.']], [5 * cm, 11.6 * cm])
s += [Paragraph('El detalle de una orden', H2)]
s += bullets([
    '<b>Editar:</b> asigna <b>vendedor</b> e <b>instalador</b>, programa la <b>fecha</b> de instalación, captura el monto cotizado, el anticipo, la comisión, las indicaciones para el instalador y si es garantía o trabajo MERIK. Al asignar un instalador, a él le aparece la instalación como <b>Nueva</b>.',
    '<b>Cotización (PDF):</b> si la orden tiene una cotización, aparece el botón <b>Ver cotización</b>.',
    '<b>Costos:</b> en <b>Costos</b> se capturan los costos de la orden; con ellos se calcula la utilidad. Una orden no se puede dar por pagada sin costos.',
    '<b>Etapa:</b> con <b>Mover a…</b> cambias la etapa. Solo Administración <b>aprueba</b>.',
    '<b>Historial:</b> <b>Ver historial</b> muestra quién hizo cada cambio y cuándo.'])
s += [Paragraph('Abonos por confirmar', H2)]
s += [p('Cuando el equipo reporta un abono, arriba aparece el aviso <b>N abonos por confirmar</b>. Toca <b>Revisar</b>: confirma el abono (se suma al anticipo) o recházalo con el motivo.')]
s += [Paragraph('Usuarios / Personal', H2)]
s += steps([
    'Toca <b>Nueva persona</b>. Escribe nombre, correo, teléfono (con o sin +52) y elige el <b>rol</b>.',
    'Pon una <b>contraseña</b> (el botón <b>Generar</b> crea una fácil de dictar) y <b>díctasela</b> a la persona: entra de inmediato. O activa <b>Mandar invitación por correo</b> para que ella cree la suya.',
    'Para cambiar nombre, teléfono o rol toca <b>Editar</b>. Ahí mismo puedes poner una <b>contraseña nueva</b> si la olvidó: se cierra su sesión y se quita el bloqueo.',
    '<b>Desactivar</b> impide entrar sin borrar nada. <b>Eliminar</b> la saca de las listas pero conserva sus órdenes e historial; en <b>Ver eliminados</b> la puedes <b>Restaurar</b>.'])
s += tip('Quién puede gestionar a quién', 'Administración gestiona administradores, vendedores e instaladores. Las cuentas de <b>Dirección</b> solo las gestiona Dirección o el Superadministrador.')

# ───────────── 7. dirección ─────────────
s += h1('7. Dirección y Superadministrador')
s += [p('Además de todo lo de Administración, Dirección ve las finanzas globales:')]
s += table([
    ['Sección', 'Para qué sirve'],
    ['Dashboard Financiero Global', 'Utilidad, vendido y costos del mes y del periodo que elijas, con el desglose de equipos y mantenimientos y la utilidad por día de venta.'],
    ['Panel de Vendedores', 'La venta de cada vendedor. Al tocar uno ves su tablero en solo lectura.'],
    ['Rendimiento Técnico', 'Qué instaló cada técnico y cuánto tardó. Al tocar una orden ves su detalle.']], [5 * cm, 11.6 * cm])
s += tip('Cómo se cuenta el mes', 'La <b>venta</b> se cuenta en el mes en que la orden se <b>aprobó</b>; lo <b>cerrado</b>, en el mes en que se pagó o se terminó la instalación. La utilidad es lo vendido menos sus costos directos. Los números los calcula siempre el servidor.')
s += tip('Costos pendientes', 'Las ventas sin costos capturados no entran al margen. Revisa que Administración los capture para que la utilidad sea real.')

# ───────────── 8. problemas ─────────────
s += h1('8. Problemas comunes')
s += table([
    ['Qué pasa', 'Qué hacer'],
    ['No puedo entrar', 'Revisa el correo (sin espacios) y la contraseña; usa el ojo para verla. Si olvidaste la contraseña, toca <b>Olvidé mi contraseña</b> o pídele una nueva a Administración.'],
    ['Dice que mi cuenta está bloqueada', 'Espera el tiempo que indica, o pide a Administración una contraseña nueva.'],
    ['No veo una orden', 'El vendedor solo ve sus órdenes y el instalador solo las asignadas. Pídele a Administración que revise la asignación.'],
    ['Una foto no se ve', 'Cierra y vuelve a abrir la orden. Las fotos se piden con un enlace que dura unos minutos.'],
    ['No se suben las fotos o no guarda', 'Necesitas internet. Espera a tener señal y toca <b>Reintentar</b>.'],
    ['Veo "Sin conexión"', 'Tu celular perdió internet. Cuando regrese, la plataforma sigue donde estabas.'],
    ['Dice "No tienes acceso a esa sección"', 'Esa pantalla es de otro rol. Usa el menú: solo muestra lo tuyo.'],
    ['Escribí un teléfono y no lo acepta', 'Escríbelo a 10 dígitos (por ejemplo 614 123 4567) o con el código de país (+52).']], [5.2 * cm, 11.4 * cm])
s += [Spacer(1, 6), Paragraph('¿Algo no funciona o falta algo? Avisa a Administración o a Dirección con el folio de la orden y una captura de pantalla.', SMALL)]

doc = SimpleDocTemplate('docs/guia-de-uso-adoors.pdf', pagesize=letter, leftMargin=2 * cm, rightMargin=2 * cm, topMargin=2 * cm, bottomMargin=2 * cm,
                        title='Guía de uso · Plataforma Adoors', author='Adoors')
doc.build(s, onFirstPage=lambda c, d: None, onLaterPages=footer)
print('Listo: docs/guia-de-uso-adoors.pdf', file=sys.stderr)
