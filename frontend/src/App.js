import { useState, useEffect } from "react";
import "@/App.css";
import axios from "axios";
import { Upload, FileText, Download, Trash2, Eye, Settings, Book, Plus, Edit2, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

function App() {
  const [books, setBooks] = useState([]);
  const [groupedBooks, setGroupedBooks] = useState({});
  const [selectedBooks, setSelectedBooks] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [viewMode, setViewMode] = useState("all"); // "all" or "by-publisher"
  const [fields, setFields] = useState({
    numero: true,
    isbn: true,
    titre: true,
    auteur: true,
    maison_edition: true,
    nb_exemplaires: true,
    prix: true,
  });
  const [language, setLanguage] = useState("ar");
  const [editingBook, setEditingBook] = useState(null);
  const [editForm, setEditForm] = useState({});

  useEffect(() => {
    loadBooks();
    loadConfig();
  }, []);

  const loadBooks = async () => {
    try {
      const response = await axios.get(`${API}/books`);
      setBooks(response.data);
      setSelectedBooks(response.data.map(b => b.id));
      
      // Also load grouped data
      const groupedResponse = await axios.get(`${API}/books-by-publisher`);
      setGroupedBooks(groupedResponse.data);
    } catch (error) {
      console.error("Error loading books:", error);
      toast.error("Erreur lors du chargement des livres");
    }
  };

  const loadConfig = async () => {
    try {
      const response = await axios.get(`${API}/config`);
      setFields({
        numero: response.data.numero,
        isbn: response.data.isbn,
        titre: response.data.titre,
        auteur: response.data.auteur,
        maison_edition: response.data.maison_edition,
        nb_exemplaires: response.data.nb_exemplaires,
        prix: response.data.prix,
      });
      setLanguage(response.data.language);
    } catch (error) {
      console.error("Error loading config:", error);
    }
  };

  const handleFileUpload = async (event) => {
    const file = event.target.files[0];
    if (!file) return;

    const formData = new FormData();
    formData.append("file", file);

    setUploading(true);
    try {
      const response = await axios.post(`${API}/upload-excel`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      toast.success(response.data.message);
      loadBooks();
    } catch (error) {
      console.error("Error uploading file:", error);
      toast.error("Erreur lors de l'importation du fichier");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  };

  const handleFieldToggle = async (field) => {
    const newFields = { ...fields, [field]: !fields[field] };
    setFields(newFields);
    
    try {
      await axios.post(`${API}/config`, {
        ...newFields,
        language,
      });
    } catch (error) {
      console.error("Error saving config:", error);
    }
  };

  const handleLanguageChange = async (lang) => {
    setLanguage(lang);
    try {
      await axios.post(`${API}/config`, {
        ...fields,
        language: lang,
      });
    } catch (error) {
      console.error("Error saving config:", error);
    }
  };

  const handleExportPDF = async () => {
    if (selectedBooks.length === 0) {
      toast.error("Veuillez sélectionner au moins un livre");
      return;
    }

    try {
      const response = await axios.post(
        `${API}/export-pdf`,
        {
          book_ids: selectedBooks,
          fields: fields,
          language: language,
        },
        { responseType: "blob" }
      );

      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", "books_list.pdf");
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success("PDF exporté avec succès");
    } catch (error) {
      console.error("Error exporting PDF:", error);
      toast.error("Erreur lors de l'exportation PDF");
    }
  };

  const handleExportByPublisher = async () => {
    if (selectedBooks.length === 0) {
      toast.error("Veuillez sélectionner au moins un livre");
      return;
    }

    try {
      toast.info("Génération des PDFs par maison d'édition...");
      const response = await axios.post(
        `${API}/export-pdf-by-publisher`,
        {
          book_ids: selectedBooks,
          fields: fields,
          language: language,
        },
        { responseType: "blob" }
      );

      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", "books_by_publisher.zip");
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success("PDFs exportés avec succès (fichier ZIP)");
    } catch (error) {
      console.error("Error exporting by publisher:", error);
      toast.error("Erreur lors de l'exportation par maison d'édition");
    }
  };

  const handleExportPublisher = async (publisher, bookIds) => {
    try {
      const response = await axios.post(
        `${API}/export-pdf`,
        {
          book_ids: bookIds,
          fields: fields,
          language: language,
        },
        { responseType: "blob" }
      );

      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `${publisher}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success(`PDF exporté: ${publisher}`);
    } catch (error) {
      console.error("Error exporting publisher:", error);
      toast.error("Erreur lors de l'exportation");
    }
  };

  const handleDeleteAll = async () => {
    if (!window.confirm("Êtes-vous sûr de vouloir supprimer tous les livres ?")) {
      return;
    }

    try {
      await axios.delete(`${API}/books`);
      toast.success("Tous les livres ont été supprimés");
      loadBooks();
    } catch (error) {
      console.error("Error deleting books:", error);
      toast.error("Erreur lors de la suppression");
    }
  };

  const handleDeleteBook = async (bookId) => {
    try {
      await axios.delete(`${API}/books/${bookId}`);
      toast.success("Livre supprimé");
      loadBooks();
    } catch (error) {
      console.error("Error deleting book:", error);
      toast.error("Erreur lors de la suppression");
    }
  };

  const handleSelectAll = (checked) => {
    if (checked) {
      setSelectedBooks(books.map(b => b.id));
    } else {
      setSelectedBooks([]);
    }
  };

  const handleSelectBook = (bookId, checked) => {
    if (checked) {
      setSelectedBooks([...selectedBooks, bookId]);
    } else {
      setSelectedBooks(selectedBooks.filter(id => id !== bookId));
    }
  };

  const startEdit = (book) => {
    setEditingBook(book.id);
    setEditForm({ ...book });
  };

  const cancelEdit = () => {
    setEditingBook(null);
    setEditForm({});
  };

  const saveEdit = async () => {
    try {
      await axios.put(`${API}/books/${editingBook}`, editForm);
      toast.success("Livre modifié");
      setEditingBook(null);
      setEditForm({});
      loadBooks();
    } catch (error) {
      console.error("Error updating book:", error);
      toast.error("Erreur lors de la modification");
    }
  };

  const fieldLabels = {
    numero: { fr: "Numéro", ar: "الرقم" },
    isbn: { fr: "ISBN", ar: "ISBN" },
    titre: { fr: "Titre", ar: "العنوان" },
    auteur: { fr: "Auteur", ar: "المؤلف" },
    maison_edition: { fr: "Maison d'édition", ar: "دار النشر" },
    nb_exemplaires: { fr: "Nombre d'exemplaires", ar: "عدد النسخ" },
    prix: { fr: "Prix", ar: "السعر" },
  };

  return (
    <div className="min-h-screen" style={{ background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)" }}>
      <Toaster position="top-right" richColors />
      
      {/* Header */}
      <div className="bg-white/10 backdrop-blur-md border-b border-white/20">
        <div className="max-w-7xl mx-auto px-6 py-6">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-white/20 rounded-xl backdrop-blur-sm">
              <Book className="h-8 w-8 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-bold text-white" style={{ fontFamily: "Cairo, sans-serif" }}>
                نظام إدارة الكتب
              </h1>
              <p className="text-white/80 text-sm">Système de gestion et formatage de livres</p>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-8">
        <Tabs defaultValue="books" className="w-full">
          <TabsList className="bg-white/10 backdrop-blur-md border border-white/20 mb-6">
            <TabsTrigger value="books" className="data-[state=active]:bg-white/20">
              <FileText className="h-4 w-4 mr-2" />
              Livres
            </TabsTrigger>
            <TabsTrigger value="config" className="data-[state=active]:bg-white/20">
              <Settings className="h-4 w-4 mr-2" />
              Configuration
            </TabsTrigger>
          </TabsList>

          {/* Books Tab */}
          <TabsContent value="books" className="space-y-6">
            {/* Actions Card */}
            <Card className="p-6 bg-white/10 backdrop-blur-md border-white/20">
              <div className="flex flex-wrap gap-4 items-center justify-between">
                <div className="flex gap-3 flex-wrap">
                  <label htmlFor="file-upload">
                    <Button
                      data-testid="upload-button"
                      disabled={uploading}
                      className="bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 text-white cursor-pointer"
                      asChild
                    >
                      <span>
                        {uploading ? (
                          "Importation..."
                        ) : (
                          <>
                            <Upload className="h-4 w-4 mr-2" />
                            Importer Excel
                          </>
                        )}
                      </span>
                    </Button>
                  </label>
                  <input
                    id="file-upload"
                    type="file"
                    accept=".xls,.xlsx"
                    onChange={handleFileUpload}
                    className="hidden"
                  />

                  <Button
                    data-testid="export-pdf-button"
                    onClick={handleExportPDF}
                    disabled={selectedBooks.length === 0}
                    className="bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700"
                  >
                    <Download className="h-4 w-4 mr-2" />
                    PDF Normal ({selectedBooks.length})
                  </Button>

                  <Button
                    data-testid="export-by-publisher-button"
                    onClick={handleExportByPublisher}
                    disabled={selectedBooks.length === 0}
                    className="bg-gradient-to-r from-purple-500 to-pink-600 hover:from-purple-600 hover:to-pink-700"
                  >
                    <Download className="h-4 w-4 mr-2" />
                    Exporter par Éditeur (ZIP)
                  </Button>
                </div>

                <div className="flex gap-3">
                  <Button
                    data-testid="view-all-button"
                    onClick={() => setViewMode("all")}
                    variant={viewMode === "all" ? "default" : "outline"}
                    className={viewMode === "all" ? "bg-gradient-to-r from-cyan-500 to-blue-600" : ""}
                  >
                    <FileText className="h-4 w-4 mr-2" />
                    Tous les livres
                  </Button>

                  <Button
                    data-testid="view-by-publisher-button"
                    onClick={() => setViewMode("by-publisher")}
                    variant={viewMode === "by-publisher" ? "default" : "outline"}
                    className={viewMode === "by-publisher" ? "bg-gradient-to-r from-cyan-500 to-blue-600" : ""}
                  >
                    <Book className="h-4 w-4 mr-2" />
                    Par Maison d'Édition
                  </Button>

                  <Button
                    data-testid="delete-all-button"
                    onClick={handleDeleteAll}
                    variant="destructive"
                    disabled={books.length === 0}
                    className="bg-gradient-to-r from-red-500 to-pink-600 hover:from-red-600 hover:to-pink-700"
                  >
                    <Trash2 className="h-4 w-4 mr-2" />
                    Tout supprimer
                  </Button>
                </div>
              </div>
            </Card>

            {/* Books Table */}
            <Card className="p-6 bg-white/95 backdrop-blur-md border-white/20 shadow-2xl">
              {viewMode === "all" ? (
                <>
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-2xl font-bold text-gray-800">
                      Liste des livres ({books.length})
                    </h2>
                    <div className="flex items-center gap-2">
                      <Checkbox
                        data-testid="select-all-checkbox"
                        checked={selectedBooks.length === books.length && books.length > 0}
                        onCheckedChange={handleSelectAll}
                      />
                      <Label>Tout sélectionner</Label>
                    </div>
                  </div>

                  {books.length === 0 ? (
                    <div className="text-center py-12">
                      <FileText className="h-16 w-16 mx-auto text-gray-400 mb-4" />
                      <p className="text-gray-500 text-lg">Aucun livre importé</p>
                      <p className="text-gray-400 text-sm mt-2">Importez un fichier Excel pour commencer</p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="w-12">Sélect.</TableHead>
                            {fields.numero && <TableHead>N°</TableHead>}
                            {fields.isbn && <TableHead>ISBN</TableHead>}
                            {fields.titre && <TableHead className="min-w-[200px]">Titre</TableHead>}
                            {fields.auteur && <TableHead>Auteur</TableHead>}
                            {fields.maison_edition && <TableHead>Éditeur</TableHead>}
                            {fields.nb_exemplaires && <TableHead>Qté</TableHead>}
                            {fields.prix && <TableHead>Prix</TableHead>}
                            <TableHead className="w-24">Actions</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {books.map((book) => (
                            <TableRow key={book.id} data-testid={`book-row-${book.id}`}>
                              <TableCell>
                                <Checkbox
                                  checked={selectedBooks.includes(book.id)}
                                  onCheckedChange={(checked) => handleSelectBook(book.id, checked)}
                                />
                              </TableCell>
                              {fields.numero && (
                                <TableCell>
                                  {editingBook === book.id ? (
                                    <Input
                                      type="number"
                                      value={editForm.numero || ""}
                                      onChange={(e) => setEditForm({ ...editForm, numero: parseInt(e.target.value) })}
                                      className="w-20"
                                    />
                                  ) : (
                                    book.numero
                                  )}
                                </TableCell>
                              )}
                              {fields.isbn && (
                                <TableCell>
                                  {editingBook === book.id ? (
                                    <Input
                                      value={editForm.isbn || ""}
                                      onChange={(e) => setEditForm({ ...editForm, isbn: e.target.value })}
                                    />
                                  ) : (
                                    book.isbn || "-"
                                  )}
                                </TableCell>
                              )}
                              {fields.titre && (
                                <TableCell className="font-medium">
                                  {editingBook === book.id ? (
                                    <Input
                                      value={editForm.titre || ""}
                                      onChange={(e) => setEditForm({ ...editForm, titre: e.target.value })}
                                    />
                                  ) : (
                                    book.titre
                                  )}
                                </TableCell>
                              )}
                              {fields.auteur && (
                                <TableCell>
                                  {editingBook === book.id ? (
                                    <Input
                                      value={editForm.auteur || ""}
                                      onChange={(e) => setEditForm({ ...editForm, auteur: e.target.value })}
                                    />
                                  ) : (
                                    book.auteur || "-"
                                  )}
                                </TableCell>
                              )}
                              {fields.maison_edition && (
                                <TableCell>
                                  {editingBook === book.id ? (
                                    <Input
                                      value={editForm.maison_edition || ""}
                                      onChange={(e) => setEditForm({ ...editForm, maison_edition: e.target.value })}
                                    />
                                  ) : (
                                    book.maison_edition || "-"
                                  )}
                                </TableCell>
                              )}
                              {fields.nb_exemplaires && (
                                <TableCell>
                                  {editingBook === book.id ? (
                                    <Input
                                      type="number"
                                      value={editForm.nb_exemplaires || ""}
                                      onChange={(e) => setEditForm({ ...editForm, nb_exemplaires: parseInt(e.target.value) })}
                                      className="w-20"
                                    />
                                  ) : (
                                    book.nb_exemplaires || "-"
                                  )}
                                </TableCell>
                              )}
                              {fields.prix && (
                                <TableCell>
                                  {editingBook === book.id ? (
                                    <Input
                                      type="number"
                                      step="0.01"
                                      value={editForm.prix || ""}
                                      onChange={(e) => setEditForm({ ...editForm, prix: parseFloat(e.target.value) })}
                                      className="w-24"
                                    />
                                  ) : (
                                    book.prix ? `${book.prix} DA` : "-"
                                  )}
                                </TableCell>
                              )}
                              <TableCell>
                                <div className="flex gap-2">
                                  {editingBook === book.id ? (
                                    <>
                                      <Button
                                        size="sm"
                                        onClick={saveEdit}
                                        className="h-8 w-8 p-0 bg-green-500 hover:bg-green-600"
                                      >
                                        <Check className="h-4 w-4" />
                                      </Button>
                                      <Button
                                        size="sm"
                                        onClick={cancelEdit}
                                        variant="outline"
                                        className="h-8 w-8 p-0"
                                      >
                                        <X className="h-4 w-4" />
                                      </Button>
                                    </>
                                  ) : (
                                    <>
                                      <Button
                                        size="sm"
                                        onClick={() => startEdit(book)}
                                        variant="outline"
                                        className="h-8 w-8 p-0"
                                      >
                                        <Edit2 className="h-4 w-4" />
                                      </Button>
                                      <Button
                                        size="sm"
                                        onClick={() => handleDeleteBook(book.id)}
                                        variant="destructive"
                                        className="h-8 w-8 p-0"
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </Button>
                                    </>
                                  )}
                                </div>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </>
              ) : (
                /* By Publisher View */
                <div>
                  <h2 className="text-2xl font-bold text-gray-800 mb-4">
                    Livres par Maison d'Édition ({Object.keys(groupedBooks).length} éditeurs)
                  </h2>
                  
                  {Object.keys(groupedBooks).length === 0 ? (
                    <div className="text-center py-12">
                      <Book className="h-16 w-16 mx-auto text-gray-400 mb-4" />
                      <p className="text-gray-500 text-lg">Aucun livre importé</p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {Object.entries(groupedBooks).map(([publisher, publisherBooks]) => (
                        <Card key={publisher} className="p-4 bg-gradient-to-r from-white/50 to-white/80 border-2 border-purple-200">
                          <div className="flex items-center justify-between mb-3">
                            <h3 className="text-xl font-bold text-purple-800 flex items-center gap-2">
                              <Book className="h-5 w-5" />
                              {publisher} ({publisherBooks.length} livres)
                            </h3>
                            <Button
                              size="sm"
                              onClick={() => handleExportPublisher(publisher, publisherBooks.map(b => b.id))}
                              className="bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700"
                            >
                              <Download className="h-4 w-4 mr-2" />
                              Exporter PDF
                            </Button>
                          </div>
                          
                          <div className="overflow-x-auto">
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  {fields.numero && <TableHead>N°</TableHead>}
                                  {fields.isbn && <TableHead>ISBN</TableHead>}
                                  {fields.titre && <TableHead className="min-w-[200px]">Titre</TableHead>}
                                  {fields.auteur && <TableHead>Auteur</TableHead>}
                                  {fields.nb_exemplaires && <TableHead>Qté</TableHead>}
                                  {fields.prix && <TableHead>Prix</TableHead>}
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {publisherBooks.map((book) => (
                                  <TableRow key={book.id}>
                                    {fields.numero && <TableCell>{book.numero}</TableCell>}
                                    {fields.isbn && <TableCell>{book.isbn || "-"}</TableCell>}
                                    {fields.titre && <TableCell className="font-medium">{book.titre}</TableCell>}
                                    {fields.auteur && <TableCell>{book.auteur || "-"}</TableCell>}
                                    {fields.nb_exemplaires && <TableCell>{book.nb_exemplaires || "-"}</TableCell>}
                                    {fields.prix && <TableCell>{book.prix ? `${book.prix} DA` : "-"}</TableCell>}
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </div>
                        </Card>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </Card>
          </TabsContent>

          {/* Configuration Tab */}
          <TabsContent value="config">
            <Card className="p-6 bg-white/95 backdrop-blur-md border-white/20 shadow-2xl">
              <h2 className="text-2xl font-bold mb-6 text-gray-800">Configuration de l'affichage</h2>
              
              <div className="space-y-6">
                {/* Language Selection */}
                <div>
                  <Label className="text-lg font-semibold mb-3 block">Langue d'affichage</Label>
                  <div className="flex gap-4">
                    <Button
                      onClick={() => handleLanguageChange("fr")}
                      variant={language === "fr" ? "default" : "outline"}
                      className={language === "fr" ? "bg-gradient-to-r from-blue-500 to-indigo-600" : ""}
                    >
                      Français
                    </Button>
                    <Button
                      onClick={() => handleLanguageChange("ar")}
                      variant={language === "ar" ? "default" : "outline"}
                      className={language === "ar" ? "bg-gradient-to-r from-blue-500 to-indigo-600" : ""}
                      style={{ fontFamily: "Cairo, sans-serif" }}
                    >
                      العربية
                    </Button>
                  </div>
                </div>

                {/* Fields Selection */}
                <div>
                  <Label className="text-lg font-semibold mb-3 block">Champs à afficher</Label>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {Object.keys(fields).map((field) => (
                      <div key={field} className="flex items-center space-x-3 p-3 bg-gray-50 rounded-lg">
                        <Checkbox
                          data-testid={`field-${field}`}
                          checked={fields[field]}
                          onCheckedChange={() => handleFieldToggle(field)}
                          id={field}
                        />
                        <Label htmlFor={field} className="cursor-pointer">
                          {fieldLabels[field][language]}
                        </Label>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

export default App;
