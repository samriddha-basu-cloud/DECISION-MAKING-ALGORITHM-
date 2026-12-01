#ifndef CLIPBOARD_H
#define CLIPBOARD_H

#include <QObject>
#include<QFont>
#include<QFontMetricsF>


class Clipboard : public QObject
{
    Q_OBJECT
public:
    explicit Clipboard(QObject *parent = nullptr);
    Q_INVOKABLE void setQmlDefaultFont(QFont font);
    static QFont qmlDefaultFont;
    static QFontMetricsF qmlFontMetrics;
    static double oneSpaceWidth;
    static double critieraTextWidth;
    static double AlternativeTextWidth;
    static QString emptyAlternativeSizeText;
    static QString emptyCriteiraSizeText;
    static double columnWidth;
public slots:
    QString text();
    QString commaFormatedText();
    QString doubleCommaFormatedText();
};

#endif // CLIPBOARD_H
