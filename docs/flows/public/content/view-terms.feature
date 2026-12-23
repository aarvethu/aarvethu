@flow:PUB-PAGE-TERMS @role:public @ui-verified
Feature: Read the Terms of Use
  As a visitor I want to read this published policy so that I know the rules that apply before I use the platform.

  Background:
    Given I am signed out and I open the "Terms & Conditions" page

  Scenario: Visitor reads the "Terms & Conditions"
    When the page finishes loading
    Then I see the heading "Terms & Conditions"
    And I see the introduction "The agreement that governs your use of AARVETHU — what the platform does, what you and a college each owe, and where liability sits."
    And I see the badges "● Current version", "Version" and "Effective" with the published version and date
    And I see the document text under its headings
    And I see a "Documents" list in the side panel with all seven documents
    And I see related cards including "Refund Policy"

  Scenario: Visitor switches to another document from the side panel
    When I choose "Privacy Notice" in the "Documents" list
    Then the "Privacy Notice" page opens
    And "Privacy Notice" is highlighted as the open document

  Scenario: Document is not published yet
    Given the "Terms & Conditions" document has not been published
    When the page loads
    Then I see "This document has not been published yet. Please check back later."
    And there is no "Retry" button

  Scenario: Signed-in visitor still reads the same published page
    Given I am signed in as a student
    When I open the "Terms & Conditions" page
    Then I still see the same "Terms & Conditions" text
