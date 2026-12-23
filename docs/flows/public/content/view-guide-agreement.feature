@flow:PUB-PAGE-GUIDE-AGREEMENT @role:public @ui-verified
Feature: Read the Guide Partner Agreement
  As a visitor I want to read this published policy so that I know the rules that apply before I use the platform.

  Background:
    Given I am signed out and I open the "Guide Partner Agreement" page

  Scenario: Visitor reads the "Guide Partner Agreement"
    When the page finishes loading
    Then I see the heading "Guide Partner Agreement"
    And I see the introduction "What a Student Guide or Dedicated Guide undertakes on AARVETHU: honest guidance, student confidentiality, free guidance to students, and no payments for admissions."
    And I see the badges "● Current version", "Version" and "Effective" with the published version and date
    And I see the document text under its headings
    And I see a "Documents" list in the side panel with all seven documents
    And I see related cards including "Terms & Conditions"

  Scenario: Visitor switches to another document from the side panel
    When I choose "Refund Policy" in the "Documents" list
    Then the "Refund Policy" page opens
    And "Refund Policy" is highlighted as the open document

  Scenario: Document is not published yet
    Given the "Guide Partner Agreement" document has not been published
    When the page loads
    Then I see "This document has not been published yet. Please check back later."
    And there is no "Retry" button

  Scenario: Signed-in visitor still reads the same published page
    Given I am signed in as a student
    When I open the "Guide Partner Agreement" page
    Then I still see the same "Guide Partner Agreement" text
