#include "clipboard.h"
#include<QGuiApplication>
#include<QClipboard>

QFont Clipboard::qmlDefaultFont;
QFontMetricsF Clipboard::qmlFontMetrics(qmlDefaultFont);
double Clipboard::oneSpaceWidth;
double Clipboard::AlternativeTextWidth;
double Clipboard::critieraTextWidth;
QString Clipboard::emptyAlternativeSizeText;
QString Clipboard::emptyCriteiraSizeText;
double Clipboard::columnWidth;

Clipboard::Clipboard(QObject *parent)
    : QObject{parent}
{

}

void Clipboard::setQmlDefaultFont(QFont font){
    qmlDefaultFont = font;
    qmlFontMetrics = QFontMetricsF(qmlDefaultFont);
    oneSpaceWidth = qmlFontMetrics.boundingRect("                    ").width()/20;
    critieraTextWidth =  qmlFontMetrics.boundingRect("Criteria 10").width();
    AlternativeTextWidth = qmlFontMetrics.boundingRect("Alternative 10").width();
    while(qmlFontMetrics.boundingRect(emptyAlternativeSizeText).width()<AlternativeTextWidth){
        emptyAlternativeSizeText.append(' ');
    }
    while(qmlFontMetrics.boundingRect(emptyCriteiraSizeText).width()<critieraTextWidth){
        emptyCriteiraSizeText.append(' ');
    }
   columnWidth = qmlFontMetrics.boundingRect("0.000").width()*2;

}

QString Clipboard::text()
{
    return qApp->clipboard()->text();
}

QString Clipboard::commaFormatedText()
{
    QString data = qApp->clipboard()->text();
    if(data.contains("\t")){
        return data.replace("\t"," , ");
    }
    else if(data.contains("\n")){
        return data.replace("\n"," , ");
    }
    return QString();
}

QString Clipboard::doubleCommaFormatedText()
{
    QString data = qApp->clipboard()->text();
    if(data.contains("\t")){
        return data.replace("\t"," ,, ");
    }
    else if(data.contains("\n")){
        return data.replace("\n"," ,, ");
    }
    return QString();
}
