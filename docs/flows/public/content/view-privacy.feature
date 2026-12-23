@flow:PUB-PAGE-PRIVACY @role:public @ui-verified
Feature: Read the Privacy policy
  As a visitor I want to read this published policy so that I know the rules that apply before I use the platform.

  Background:
    Given I am signed out and I open the "Privacy Notice" page

  Scenario: Visitor reads the "Privacy Notice"
    When the page finishes loading
    Then I see the heading "Privacy Notice"
    And I see the introduction "What personal data we collect, why we collect it, who we share it with, how long we keep it, and the rights you have over it under the Digital Personal Data Protection Act, 2023."
    And I see the badges "● Current version", "Version" and "Effective" with the published version and date
    And I see the document text under its headings
    And I see a "Documents" list in the side panel with all seven documents
    And I see related cards including "Refund Policy"

  Scenario: Visitor switches to another document from the side panel
    When I choose "Terms & Conditions" in the "Documents" list
    Then the "Terms & Conditions" page opens
    And "Terms & Conditions" is highlighted as the open document

  Scenario: Document is not published yet
    Given the "Privacy Notice" document has not been published
    When the page loads
    Then I see "This document has not been published yet. Please check back later."
    And there is no "Retry" button

  Scenario: Signed-in visitor still reads the same published page
    Given I am signed in as a student
    When I open the "Privacy Notice" page
    Then I still see the same "Privacy Notice" text
