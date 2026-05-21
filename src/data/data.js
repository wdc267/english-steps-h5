const XLSX = require('xlsx');
const fs = require('fs');

function convertExcelToJson(excelFilePath, outputJsonPath) {
    // 读取Excel文件
    const workbook = XLSX.readFile(excelFilePath);
    
    // 获取第一个工作表
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    
    // 将工作表转换为JSON数组
    const data = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
    
    // 找到表头行（包含"章节"、"章节名称"等的行）
    let headerRowIndex = -1;
    for (let i = 0; i < data.length; i++) {
        const row = data[i];
        if (row[0] === '章节' && row[1] === '章节名称' && row[2] === '单词') {
            headerRowIndex = i;
            break;
        }
    }
    
    if (headerRowIndex === -1) {
        console.error('未找到表头行');
        return;
    }
    
    // 获取数据行
    const dataRows = data.slice(headerRowIndex + 1);
    
    // 存储章节信息
    const chaptersMap = new Map();
    
    // 处理每一行数据
    dataRows.forEach(row => {
        if (!row[0] || row[0].toString().trim() === '') return; // 跳过空行
        
        const chapter = row[0].toString().trim();
        const chapterName = row[1] ? row[1].toString().trim() : '';
        const word = row[2] ? row[2].toString().trim() : '';
        
        // 如果没有单词，跳过
        if (!word) return;
        
        const pronunciation = row[3] ? row[3].toString().trim() : '';
        const partOfSpeech = row[4] ? row[4].toString().trim() : '';
        const meaning = row[5] ? row[5].toString().trim() : '';
        
        if (!chaptersMap.has(chapter)) {
            chaptersMap.set(chapter, {
                chapter: chapter,
                chapterName: chapterName,
                words: []
            });
        }
        
        const chapterData = chaptersMap.get(chapter);
        chapterData.words.push({
            word: word,
            pronunciation: pronunciation,
            partOfSpeech: partOfSpeech,
            meaning: meaning
        });
    });
    
    // 转换为数组并排序
    const result = Array.from(chaptersMap.values()).sort((a, b) => {
        // 按照章节数字排序
        const numA = parseInt(a.chapter.replace('Lesson ', ''));
        const numB = parseInt(b.chapter.replace('Lesson ', ''));
        return numA - numB;
    });
    
    // 检查是否有缺失的章节（例如Lesson 1和Lesson 2之间是否有断层）
    const allChapters = [];
    for (let i = 1; i <= 2; i++) {
        const chapterKey = `Lesson ${i}`;
        const existingChapter = result.find(c => c.chapter === chapterKey);
        if (existingChapter) {
            allChapters.push(existingChapter);
        } else {
            // 如果没有单词，添加空数组的章节
            allChapters.push({
                chapter: chapterKey,
                chapterName: getChapterNameByLesson(i),
                words: []
            });
        }
    }
    
    // 写入JSON文件
    fs.writeFileSync(outputJsonPath, JSON.stringify(allChapters, null, 2), 'utf-8');
    console.log(`JSON文件已生成: ${outputJsonPath}`);
    console.log(`共处理 ${allChapters.length} 个章节`);
    
    return allChapters;
}

// 根据课程编号获取章节名称（可以扩展）
function getChapterNameByLesson(lessonNum) {
    const chapterNames = {
        1: 'Excuse me! 对不起',
        2: 'Is this your...? 这是你的...吗？'
    };
    return chapterNames[lessonNum] || '';
}

// 使用示例
if (require.main === module) {
    const excelFile = './新概念英语第一册1-2课单词表_豆包AI生成.xlsx';
    const outputJson = './output.json';
    
    try {
        const result = convertExcelToJson(excelFile, outputJson);
        console.log('转换结果:', JSON.stringify(result, null, 2));
    } catch (error) {
        console.error('转换失败:', error.message);
    }
}

module.exports = convertExcelToJson;
convertExcelToJson('./新概念英语第一册1-2课单词表_豆包AI生成.xlsx', './output.json');